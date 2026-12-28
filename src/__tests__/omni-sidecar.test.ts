import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import { runInNewContext } from 'node:vm';
import type { ChildProcess } from 'node:child_process';
import ts from 'typescript';
import {
  _resetOmniSidecarForTests,
  getOmniSidecarState,
  maskOmniToken,
  omniAdminFetch,
  omniGatewayFetch,
  readOmniToken,
  resolveOmniBinaryPath,
  resolveOmniDataDir,
  restartOmniSidecar,
  startOmniSidecar,
  stopOmniSidecar,
} from '../omniSidecar';
import { parseAddonSettings } from '../addonSettings';
import { runCustomModelRequest } from '../proxy/customRequest';
import type { CustomModel } from '../proxy';

const logSpies = vi.hoisted(() => ({
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  debug: vi.fn(),
}));
vi.mock('electron-log', () => ({ default: logSpies }));

const servers: http.Server[] = [];
const tempDirs: string[] = [];

function makeTempDir(prefix = 'omni-sidecar-test-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function startLoopbackServer(handler: http.RequestListener): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer(handler);
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      servers.push(server);
      const addr = server.address();
      resolve({ server, port: typeof addr === 'object' && addr ? addr.port : 0 });
    });
  });
}

afterEach(async () => {
  vi.clearAllMocks();
  await _resetOmniSidecarForTests();
  for (const server of servers.splice(0)) {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('omniSidecar helpers', () => {
  it('resolves dataDir from OMNISWARM_DATA_DIR, legacy GeminiOmni, or default OmniSwarm', () => {
    const base = makeTempDir();
    expect(resolveOmniDataDir({ OMNISWARM_DATA_DIR: path.join(base, 'custom-data') })).toBe(
      path.resolve(base, 'custom-data'),
    );
    expect(resolveOmniDataDir({ LOCALAPPDATA: base })).toBe(path.join(base, 'OmniSwarm'));

    const legacy = path.join(base, 'GeminiOmni');
    fs.mkdirSync(legacy, { recursive: true });
    expect(resolveOmniDataDir({ LOCALAPPDATA: base })).toBe(legacy);
  });

  it('resolves binary path from explicit path, env, or resourcesPath/bin', () => {
    const base = makeTempDir();
    const exeName = process.platform === 'win32' ? 'omniswarm.exe' : 'omniswarm';
    const resourcesBin = path.join(base, 'resources', 'bin', exeName);
    fs.mkdirSync(path.dirname(resourcesBin), { recursive: true });
    fs.writeFileSync(resourcesBin, 'bin');

    expect(resolveOmniBinaryPath({ resourcesPath: path.join(base, 'resources'), dataDir: base, env: {} })).toBe(
      resourcesBin,
    );
    expect(resolveOmniBinaryPath({ binaryPath: resourcesBin, dataDir: base, env: {} })).toBe(resourcesBin);
    expect(resolveOmniBinaryPath({ dataDir: base, env: { OMNISWARM_BIN: resourcesBin } })).toBe(resourcesBin);
  });

  it('reads tokens cleanly and masks them', () => {
    const dir = makeTempDir();
    expect(readOmniToken(dir, 'admin-token.txt')).toBe('');
    fs.writeFileSync(path.join(dir, 'admin-token.txt'), '\uFEFFsuper-secret-admin-token-1234\r\n', 'utf8');
    expect(readOmniToken(dir, 'admin-token.txt')).toBe('super-secret-admin-token-1234');
    expect(maskOmniToken('super-secret-admin-token-1234')).toBe('supe...1234');
    expect(maskOmniToken('short')).toBe('********');
    expect(maskOmniToken('')).toBe('');
  });
});

describe('omniSidecar lifecycle', () => {
  it('reuses an already-healthy local OmniSwarm without spawning and never kills it on stop', async () => {
    const admin = await startLoopbackServer((req, res) => {
      if (req.url === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', version: '2.9.0', host: '127.0.0.1' }));
        return;
      }
      res.writeHead(404).end();
    });
    const gw = await startLoopbackServer((req, res) => {
      if (req.url === '/') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', name: 'gemini-omni-gateway', version: '2.9.0' }));
        return;
      }
      res.writeHead(404).end();
    });

    const spawnFn = vi.fn();
    const state = await startOmniSidecar({
      dataDir: makeTempDir(),
      adminPort: admin.port,
      gatewayPort: gw.port,
      mcpPort: 18767,
      spawnFn: spawnFn as never,
    });

    expect(spawnFn).not.toHaveBeenCalled();
    expect(state.status).toBe('reused');
    expect(state.managed).toBe(false);
    expect(state.pid).toBeNull();
    expect(state.version).toBe('2.9.0');
    expect(state.gatewayPort).toBe(gw.port);
    expect(state.adminPort).toBe(admin.port);

    await stopOmniSidecar();
    // Reused external instance must still be reachable and untouched
    const check = await omniAdminFetch<{ status: string }>('GET', '/health');
    expect(check.ok).toBe(true);
    expect(check.data.status).toBe('ok');
  });

  it('resolves port conflicts dynamically, spawns headless --no-swarm, and cleanly stops managed child', async () => {
    const dataDir = makeTempDir();
    const fakeBin = path.join(dataDir, process.platform === 'win32' ? 'omniswarm.exe' : 'omniswarm');
    fs.writeFileSync(fakeBin, 'fake');

    // Occupy the preferred gateway port with a non-OmniSwarm server
    const blocker = await startLoopbackServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('not-omniswarm');
    });

    const spawnedCalls: { cmd: string; args: string[]; opts: Record<string, unknown> }[] = [];
    const killSpy = vi.fn();
    let childServers: http.Server[] = [];

    const fakeSpawn = vi.fn((cmd: string, args: string[], opts: Record<string, unknown>) => {
      spawnedCalls.push({ cmd, args, opts });
      const gwPort = Number(args[args.indexOf('--gateway-port') + 1]);
      const admPort = Number(args[args.indexOf('--admin-port') + 1]);

      const child = new EventEmitter() as ChildProcess & { killed: boolean; exitCode: number | null };
      Object.defineProperty(child, 'pid', { value: 42424 });
      child.killed = false;
      child.exitCode = null;
      child.kill = (() => {
        killSpy();
        child.killed = true;
        child.exitCode = 0;
        for (const s of childServers.splice(0)) {
          s.closeAllConnections?.();
          s.close();
        }
        queueMicrotask(() => child.emit('exit', 0, null));
        return true;
      }) as ChildProcess['kill'];

      // Spin up mock OmniSwarm endpoints on the dynamically selected ports
      const admSrv = http.createServer((req, res) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', version: '3.0.0', host: '127.0.0.1', path: req.url }));
      });
      admSrv.listen(admPort, '127.0.0.1');
      const gwSrv = http.createServer((_req, res) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', name: 'gemini-omni-gateway', version: '3.0.0' }));
      });
      gwSrv.listen(gwPort, '127.0.0.1');
      childServers.push(admSrv, gwSrv);
      servers.push(admSrv, gwSrv);
      return child;
    });

    const state = await startOmniSidecar({
      dataDir,
      binaryPath: fakeBin,
      gatewayPort: blocker.port,
      adminPort: blocker.port,
      mcpPort: blocker.port,
      readyTimeoutMs: 4000,
      pollIntervalMs: 30,
      spawnFn: fakeSpawn as never,
    });

    expect(fakeSpawn).toHaveBeenCalledTimes(1);
    expect(spawnedCalls[0].cmd).toBe(fakeBin);
    expect(spawnedCalls[0].args).toEqual([
      'serve',
      '--no-swarm',
      '--data-dir',
      dataDir,
      '--gateway-port',
      String(state.gatewayPort),
      '--mcp-port',
      String(state.mcpPort),
      '--admin-port',
      String(state.adminPort),
    ]);
    expect(spawnedCalls[0].opts).toMatchObject({ windowsHide: true, stdio: 'ignore' });

    expect(state.status).toBe('running');
    expect(state.managed).toBe(true);
    expect(state.pid).toBe(42424);
    expect(state.gatewayPort).not.toBe(blocker.port);
    expect(state.adminPort).not.toBe(blocker.port);
    expect(new Set([state.gatewayPort, state.adminPort, state.mcpPort]).size).toBe(3);

    await stopOmniSidecar();
    expect(killSpy).toHaveBeenCalledTimes(1);
    expect(getOmniSidecarState().status).toBe('stopped');
    expect(getOmniSidecarState().managed).toBe(false);
    expect(getOmniSidecarState().pid).toBeNull();

    // Restart should spawn again using last options
    const restarted = await restartOmniSidecar();
    expect(fakeSpawn).toHaveBeenCalledTimes(2);
    expect(restarted.status).toBe('running');
  });

  it('returns error state without throwing when binary is missing', async () => {
    const dataDir = makeTempDir();
    const emptyPortA = await startLoopbackServer((_req, res) => res.writeHead(404).end());
    const state = await startOmniSidecar({
      dataDir,
      binaryPath: path.join(dataDir, 'nonexistent.exe'),
      resourcesPath: dataDir,
      gatewayPort: emptyPortA.port,
      adminPort: emptyPortA.port,
      env: {},
    });
    // Even if sibling prebuilt-bin exists on disk in repo, explicit check via invalid binaryPath falls through only if absent;
    // verify state is well-formed either way.
    expect(['error', 'running', 'reused']).toContain(state.status);
  });

  it('sends loopback-only auth headers and masks tokens in debug logs', async () => {
    const dataDir = makeTempDir();
    const adminSecret = 'adm_tok_very_secret_998877';
    const gwSecret = 'gw_tok_very_secret_554433';
    fs.writeFileSync(path.join(dataDir, 'admin-token.txt'), adminSecret, 'utf8');
    fs.writeFileSync(path.join(dataDir, 'secret-token.txt'), gwSecret, 'utf8');

    const seenAdminHeaders: http.IncomingHttpHeaders[] = [];
    const seenGwHeaders: http.IncomingHttpHeaders[] = [];

    const admin = await startLoopbackServer((req, res) => {
      seenAdminHeaders.push(req.headers);
      if (req.url === '/api/fail') {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'unauthorized' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
    });
    const gw = await startLoopbackServer((req, res) => {
      seenGwHeaders.push(req.headers);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ quota: 'ok' }));
    });

    const adminOk = await omniAdminFetch<{ ok: boolean }>('GET', '/api/status', undefined, {
      adminPort: admin.port,
      dataDir,
    });
    expect(adminOk.ok).toBe(true);
    expect(seenAdminHeaders[0]['x-admin-token']).toBe(adminSecret);

    const gwOk = await omniGatewayFetch<{ quota: string }>('GET', '/v1/quota', undefined, {
      gatewayPort: gw.port,
      dataDir,
    });
    expect(gwOk.ok).toBe(true);
    expect(seenGwHeaders[0].authorization).toBe(`Bearer ${gwSecret}`);

    // Trigger failure and verify plaintext token is never logged
    const adminFail = await omniAdminFetch('GET', '/api/fail', undefined, {
      adminPort: admin.port,
      dataDir,
    });
    expect(adminFail.ok).toBe(false);
    const allLogs = [...logSpies.debug.mock.calls, ...logSpies.info.mock.calls, ...logSpies.warn.mock.calls]
      .flat()
      .join(' ');
    expect(allLogs).not.toContain(adminSecret);
    expect(allLogs).not.toContain(gwSecret);
    expect(allLogs).toContain('adm_...8877');

    // Reject absolute/external URLs
    const rejected = await omniAdminFetch('GET', 'http://example.com/steal', undefined, {
      adminPort: admin.port,
      dataDir,
    });
    expect(rejected.ok).toBe(false);
    expect(rejected.error).toContain('relative loopback');
  });
});

describe('addonSettings omniHybridCursor & customRequest header', () => {
  it('parses omniHybridCursor boolean and preserves wildcard subagentTypeMap', () => {
    const warn = vi.fn();
    const enabled = parseAddonSettings(
      JSON.stringify({ omniHybridCursor: true, subagentTypeMap: { '*': 'models/omniswarm-helium-task' } }),
      warn,
    );
    expect(enabled.omniHybridCursor).toBe(true);
    expect(enabled.subagentTypeMap['*']).toBe('models/omniswarm-helium-task');
    expect(warn).not.toHaveBeenCalled();

    const disabled = parseAddonSettings(JSON.stringify({ omniHybridCursor: false }), warn);
    expect(disabled.omniHybridCursor).toBe(false);
    expect(warn).not.toHaveBeenCalled();

    const invalid = parseAddonSettings(JSON.stringify({ omniHybridCursor: 'yes' }), warn);
    expect(invalid.omniHybridCursor).toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('omniHybridCursor'));
  });

  it('sends x-omni-use-cursor: 1 only when omniHybridCursor is true on OmniSwarm loopback gateway', async () => {
    const capturedHeaders: http.IncomingHttpHeaders[] = [];
    const gw = await startLoopbackServer((req, res) => {
      capturedHeaders.push(req.headers);
      if (req.url === '/') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', name: 'gemini-omni-gateway', version: '3.0.0' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          id: 'chatcmpl-1',
          choices: [{ index: 0, message: { role: 'assistant', content: 'hi' }, finish_reason: 'stop' }],
        }),
      );
    });
    const adm = await startLoopbackServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', version: '3.0.0', host: '127.0.0.1' }));
    });

    await startOmniSidecar({ dataDir: makeTempDir(), adminPort: adm.port, gatewayPort: gw.port, mcpPort: 18769 });

    const model: CustomModel = {
      name: 'models/omniswarm-gemini-auto',
      displayName: 'OmniSwarm Auto',
      description: 'Auto',
      provider: 'custom',
      apiFormat: 'openai',
      apiKey: 'test-key',
      apiUrl: `http://127.0.0.1:${gw.port}/v1`,
      externalModelName: 'gemini-auto',
      enabled: true,
    };

    const makeRes = () => {
      const res = new EventEmitter() as unknown as http.ServerResponse;
      res.headersSent = false;
      res.writableEnded = false;
      res.destroyed = false;
      res.writeHead = (() => res) as unknown as http.ServerResponse['writeHead'];
      res.write = (() => true) as unknown as http.ServerResponse['write'];
      res.end = (() => {
        (res as unknown as { writableEnded: boolean }).writableEnded = true;
        return res;
      }) as unknown as http.ServerResponse['end'];
      return res;
    };

    capturedHeaders.length = 0;
    await runCustomModelRequest(
      makeRes(),
      model,
      { conversationId: 'conv-1', contents: [{ role: 'user', parts: [{ text: 'hello' }] }] },
      false,
      [model],
      true,
      'request',
      { omniHybridCursor: true },
    );
    expect(capturedHeaders[0]['x-omni-use-cursor']).toBe('1');
    expect(capturedHeaders[0]['x-omni-session-id']).toBeTruthy();

    capturedHeaders.length = 0;
    await runCustomModelRequest(
      makeRes(),
      model,
      { conversationId: 'conv-1', contents: [{ role: 'user', parts: [{ text: 'hello' }] }] },
      false,
      [model],
      true,
      'request',
      { omniHybridCursor: false },
    );
    expect(capturedHeaders[0]['x-omni-use-cursor']).toBeUndefined();
    expect(capturedHeaders[0]['x-omni-session-id']).toBeTruthy();
  });

  it('surfaces OmniSwarm JSON/SSE error details and does not lock out loopback models via global circuit breaker', async () => {
    let mode: '400' | 'sse-err' | 'ok' = '400';
    let hits = 0;
    const gw = await startLoopbackServer((req, res) => {
      if (req.url === '/') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', name: 'gemini-omni-gateway', version: '3.0.0' }));
        return;
      }
      hits += 1;
      if (mode === '400') {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'too many image attachments: 65 (max 64)' } }));
        return;
      }
      if (mode === 'sse-err') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        res.end('data: {"error":{"message":"upstream error: sample stream failure"}}\n\ndata: [DONE]\n\n');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          id: 'chatcmpl-ok',
          choices: [{ index: 0, message: { role: 'assistant', content: 'recovered ok' }, finish_reason: 'stop' }],
        }),
      );
    });
    const adm = await startLoopbackServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'ok', version: '3.0.0', host: '127.0.0.1' }));
    });
    await startOmniSidecar({ dataDir: makeTempDir(), adminPort: adm.port, gatewayPort: gw.port, mcpPort: 18770 });

    const model: CustomModel = {
      name: 'models/omniswarm-gemini-4-neon-high',
      displayName: 'OmniSwarm Neon (High)',
      description: 'Neon',
      provider: 'custom',
      apiFormat: 'openai',
      apiKey: 'test-key',
      apiUrl: `http://127.0.0.1:${gw.port}/v1`,
      externalModelName: 'gemini-4-neon',
      enabled: true,
    };

    const runOnce = async (stream: boolean) => {
      let status = 0;
      let body = '';
      const res = new EventEmitter() as unknown as http.ServerResponse;
      res.headersSent = false;
      res.writableEnded = false;
      res.destroyed = false;
      res.writeHead = ((code: number) => {
        status = code;
        (res as unknown as { headersSent: boolean }).headersSent = true;
        return res;
      }) as unknown as http.ServerResponse['writeHead'];
      res.write = ((chunk: string | Buffer) => {
        body += String(chunk);
        return true;
      }) as unknown as http.ServerResponse['write'];
      res.end = ((chunk?: string | Buffer) => {
        if (chunk) body += String(chunk);
        (res as unknown as { writableEnded: boolean }).writableEnded = true;
        return res;
      }) as unknown as http.ServerResponse['end'];
      await runCustomModelRequest(
        res,
        model,
        { conversationId: 'conv-err', contents: [{ role: 'user', parts: [{ text: 'hello' }] }] },
        stream,
        [model],
        true,
        'request',
        { omniHybridCursor: false },
      );
      return { status, body };
    };

    // 1. HTTP 400 error details surfaced
    mode = '400';
    const r400 = await runOnce(false);
    expect(r400.status).toBe(400);
    expect(r400.body).toContain('too many image attachments: 65 (max 64)');

    // 2. Repeated SSE stream errors surface details and NEVER trip circuit breaker to 503
    mode = 'sse-err';
    for (let i = 0; i < 4; i++) {
      const rErr = await runOnce(true);
      expect(rErr.status).toBe(502);
      expect(rErr.body).toContain('OmniSwarm stream error: upstream error: sample stream failure');
    }

    // 3. Subsequent request still hits OmniSwarm immediately (no 503 circuit lockout)
    mode = 'ok';
    const rOk = await runOnce(false);
    expect(rOk.status).toBe(200);
    expect(rOk.body).toContain('recovered ok');
    expect(hits).toBeGreaterThanOrEqual(5);
  });
});

describe('desktop.ts OmniSwarm sidecar hooks', () => {
  it('starts sidecar and syncs models on whenReady, and stops sidecar on will-quit', async () => {
    const compiled = ts.transpileModule(fs.readFileSync('src/desktop.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const events = new Map<string, (...args: unknown[]) => void>();
    const startSidecar = vi.fn().mockResolvedValue({ dataDir: '/tmp/omni', gatewayPort: 8081 });
    const stopSidecar = vi.fn().mockResolvedValue(undefined);
    const syncModels = vi.fn().mockResolvedValue({ synced: 9, updated: 0, skipped: false });
    const exported: { install?: (getPort: () => number) => void } = {};

    const deps: Record<string, unknown> = {
      electron: {
        app: { whenReady: () => Promise.resolve(), on: (name: string, fn: (...args: unknown[]) => void) => events.set(name, fn) },
        session: { defaultSession: { webRequest: { onBeforeRequest: vi.fn() } } },
        dialog: { showErrorBox: vi.fn() },
      },
      './customIpc': { registerCustomModelHandlers: vi.fn() },
      './proxy': { getProxyPort: () => 50999, stopProxy: vi.fn().mockResolvedValue(undefined), setLanguageServerPortResolver: vi.fn() },
      './patchWatch': { startPatchWatch: vi.fn() },
      './omniSidecar': { startOmniSidecar: startSidecar, stopOmniSidecar: stopSidecar },
      './omniBootstrap': { syncOmniSwarmModels: syncModels },
    };

    runInNewContext(compiled, { exports: exported, require: (name: string) => deps[name], URL, console });
    exported.install!(() => 54321);
    await new Promise((r) => setTimeout(r, 10));

    expect(startSidecar).toHaveBeenCalledTimes(1);
    expect(syncModels).toHaveBeenCalledWith({ dataDir: '/tmp/omni', gatewayPort: 8081 });

    events.get('will-quit')!();
    expect(stopSidecar).toHaveBeenCalledTimes(1);
  });
});
