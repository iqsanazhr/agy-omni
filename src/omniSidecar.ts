/**
 * Managed headless OmniSwarm sidecar lifecycle and loopback HTTP client.
 *
 * Spawns `omniswarm.exe serve --no-swarm ...` bound to 127.0.0.1 only, reuses
 * an already-healthy local OmniSwarm instance when present, dynamically selects
 * free loopback ports on conflict with non-OmniSwarm processes, and cleanly
 * stops only the child process that it spawned.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as net from 'node:net';
import * as os from 'node:os';
import * as path from 'node:path';
import log from 'electron-log';

export const DEFAULT_OMNI_GATEWAY_PORT = 8081;
export const DEFAULT_OMNI_MCP_PORT = 8767;
export const DEFAULT_OMNI_ADMIN_PORT = 8768;
const LOOPBACK_HOST = '127.0.0.1';

export interface OmniSidecarState {
  status: 'stopped' | 'starting' | 'running' | 'reused' | 'error';
  managed: boolean;
  pid: number | null;
  gatewayPort: number;
  adminPort: number;
  mcpPort: number;
  dataDir: string;
  binaryPath: string;
  version?: string;
  error?: string;
  startedAt?: number;
}

export interface ResolveOmniBinaryOptions {
  binaryPath?: string;
  resourcesPath?: string;
  dataDir?: string;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
}

export interface StartOmniSidecarOptions {
  dataDir?: string;
  binaryPath?: string;
  resourcesPath?: string;
  gatewayPort?: number;
  adminPort?: number;
  mcpPort?: number;
  readyTimeoutMs?: number;
  pollIntervalMs?: number;
  env?: NodeJS.ProcessEnv;
  /** Optional spawn override for deterministic unit testing. */
  spawnFn?: typeof spawn;
}

export interface OmniFetchOptions {
  timeoutMs?: number;
  headers?: Record<string, string>;
  adminPort?: number;
  gatewayPort?: number;
  dataDir?: string;
  token?: string;
}

export interface OmniFetchResult<T = unknown> {
  ok: boolean;
  status: number;
  data: T;
  error?: string;
}

export type OmniTokenFile = 'admin-token.txt' | 'secret-token.txt';

export function maskOmniToken(token: string): string {
  const trimmed = (token || '').trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '********';
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
}

export function resolveOmniDataDir(env: NodeJS.ProcessEnv = process.env): string {
  if (env.OMNISWARM_DATA_DIR && env.OMNISWARM_DATA_DIR.trim()) {
    return path.resolve(env.OMNISWARM_DATA_DIR.trim());
  }
  const baseDir =
    env.LOCALAPPDATA ||
    (process.platform === 'win32'
      ? path.join(os.homedir(), 'AppData', 'Local')
      : env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'));
  const legacyDir = path.join(baseDir, 'GeminiOmni');
  try {
    if (fs.existsSync(legacyDir)) return legacyDir;
  } catch {
    // Fall through to default OmniSwarm dir
  }
  return path.join(baseDir, 'OmniSwarm');
}

function isExistingFile(candidate: string): boolean {
  if (!candidate) return false;
  try {
    return fs.statSync(candidate).isFile();
  } catch {
    return false;
  }
}

export function resolveOmniBinaryPath(options: ResolveOmniBinaryOptions = {}): string {
  const env = options.env || process.env;
  const exeName = process.platform === 'win32' ? 'omniswarm.exe' : 'omniswarm';
  const procResources = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  const dataDir = options.dataDir || resolveOmniDataDir(env);

  const candidates = [
    options.binaryPath || '',
    env.OMNISWARM_BIN || '',
    options.resourcesPath ? path.join(options.resourcesPath, 'bin', exeName) : '',
    procResources ? path.join(procResources, 'bin', exeName) : '',
    path.join(__dirname, 'bin', exeName),
    path.join(__dirname, '..', 'bin', exeName),
    path.resolve(__dirname, '..', '..', 'prebuilt-bin', exeName),
    options.cwd ? path.resolve(options.cwd, '..', 'prebuilt-bin', exeName) : '',
    path.join(dataDir, exeName),
  ];

  for (const candidate of candidates) {
    if (isExistingFile(candidate)) return candidate;
  }
  return '';
}

export function readOmniToken(dataDir: string, filename: OmniTokenFile): string {
  if (!dataDir) return '';
  try {
    const tokenPath = path.join(dataDir, filename);
    if (!fs.existsSync(tokenPath)) return '';
    return fs.readFileSync(tokenPath, 'utf8').replace(/^\uFEFF/, '').trim();
  } catch {
    return '';
  }
}

function createInitialState(env: NodeJS.ProcessEnv = process.env): OmniSidecarState {
  return {
    status: 'stopped',
    managed: false,
    pid: null,
    gatewayPort: Number(env.OMNISWARM_GATEWAY_PORT || DEFAULT_OMNI_GATEWAY_PORT),
    adminPort: Number(env.OMNISWARM_ADMIN_PORT || DEFAULT_OMNI_ADMIN_PORT),
    mcpPort: Number(env.OMNISWARM_MCP_PORT || DEFAULT_OMNI_MCP_PORT),
    dataDir: resolveOmniDataDir(env),
    binaryPath: '',
  };
}

let state: OmniSidecarState = createInitialState();
let managedChild: ChildProcess | null = null;
let startPromise: Promise<OmniSidecarState> | null = null;
let lastStartOptions: StartOmniSidecarOptions | undefined;

export function getOmniSidecarState(): OmniSidecarState {
  return { ...state };
}

function normalizeRoutePath(routePath: string): string {
  const raw = (routePath || '/').trim();
  if (!raw) return '/';
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw) || raw.startsWith('//')) {
    throw new Error('OmniSwarm fetch only accepts relative loopback route paths');
  }
  return raw.startsWith('/') ? raw : `/${raw}`;
}

function loopbackHttpJson<T = unknown>(
  port: number,
  method: string,
  routePath: string,
  body?: unknown,
  extraHeaders: Record<string, string> = {},
  timeoutMs = 5000,
): Promise<OmniFetchResult<T>> {
  return new Promise((resolve) => {
    let normalizedPath: string;
    try {
      normalizedPath = normalizeRoutePath(routePath);
    } catch (error) {
      resolve({
        ok: false,
        status: 0,
        data: {} as T,
        error: error instanceof Error ? error.message : String(error),
      });
      return;
    }

    const payload =
      body !== undefined && body !== null ? Buffer.from(JSON.stringify(body), 'utf8') : null;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...extraHeaders,
    };
    if (payload) {
      headers['Content-Type'] = 'application/json; charset=utf-8';
      headers['Content-Length'] = String(payload.length);
    }

    const req = http.request(
      {
        hostname: LOOPBACK_HOST,
        port,
        path: normalizedPath,
        method: method.toUpperCase(),
        headers,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let data: unknown = {};
          if (raw) {
            try {
              data = JSON.parse(raw);
            } catch {
              data = { raw };
            }
          }
          const status = res.statusCode || 0;
          const ok = status >= 200 && status < 300;
          const error =
            !ok && data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
              ? (data as { error: string }).error
              : !ok
                ? `HTTP ${status}`
                : undefined;
          resolve({ ok, status, data: data as T, ...(error ? { error } : {}) });
        });
      },
    );

    req.on('error', (error) => {
      resolve({
        ok: false,
        status: 0,
        data: {} as T,
        error: error.message || 'Connection failed',
      });
    });
    req.on('timeout', () => {
      req.destroy(new Error('Request timed out'));
    });

    if (payload) req.write(payload);
    req.end();
  });
}

interface OmniHealthProbe {
  healthy: boolean;
  version?: string;
}

async function probeOmniSwarm(adminPort: number, gatewayPort: number, timeoutMs = 800): Promise<OmniHealthProbe> {
  const [adminResp, gwResp] = await Promise.all([
    loopbackHttpJson<Record<string, unknown>>(adminPort, 'GET', '/health', undefined, {}, timeoutMs),
    loopbackHttpJson<Record<string, unknown>>(gatewayPort, 'GET', '/', undefined, {}, timeoutMs),
  ]);

  const adminData = adminResp.data && typeof adminResp.data === 'object' ? adminResp.data : {};
  const gwData = gwResp.data && typeof gwResp.data === 'object' ? gwResp.data : {};

  const adminOk = adminResp.ok && adminData.status === 'ok';
  const gwOk =
    gwResp.ok &&
    gwData.status === 'ok' &&
    (gwData.name === 'gemini-omni-gateway' || typeof gwData.version === 'string');

  if (!adminOk || !gwOk) return { healthy: false };

  const version =
    (typeof adminData.version === 'string' && adminData.version) ||
    (typeof gwData.version === 'string' && gwData.version) ||
    undefined;
  return { healthy: true, version };
}

function isLoopbackPortFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.unref();
    tester.once('error', () => resolve(false));
    tester.once('listening', () => {
      tester.close(() => resolve(true));
    });
    tester.listen(port, LOOPBACK_HOST);
  });
}

function allocateFreeLoopbackPort(exclude: Set<number>): Promise<number> {
  return new Promise((resolve, reject) => {
    const attempt = (tries: number) => {
      const server = net.createServer();
      server.unref();
      server.once('error', reject);
      server.once('listening', () => {
        const address = server.address();
        const port = address && typeof address === 'object' ? address.port : 0;
        server.close(() => {
          if (port > 0 && !exclude.has(port)) {
            exclude.add(port);
            resolve(port);
          } else if (tries > 0) {
            attempt(tries - 1);
          } else {
            reject(new Error('Failed to allocate a free loopback port'));
          }
        });
      });
      server.listen(0, LOOPBACK_HOST);
    };
    attempt(8);
  });
}

async function resolveAvailablePorts(
  preferredGateway: number,
  preferredMcp: number,
  preferredAdmin: number,
): Promise<{ gatewayPort: number; mcpPort: number; adminPort: number }> {
  const reserved = new Set<number>();
  const pick = async (preferred: number): Promise<number> => {
    if (preferred > 0 && !reserved.has(preferred) && (await isLoopbackPortFree(preferred))) {
      reserved.add(preferred);
      return preferred;
    }
    return allocateFreeLoopbackPort(reserved);
  };
  const gatewayPort = await pick(preferredGateway);
  const mcpPort = await pick(preferredMcp);
  const adminPort = await pick(preferredAdmin);
  return { gatewayPort, mcpPort, adminPort };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function killManagedProcess(child: ChildProcess): Promise<void> {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.killed) {
      resolve();
      return;
    }
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    child.once('exit', done);
    child.once('close', done);
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // Ignore if already exited
      }
      done();
    }, 2000);
    timer.unref();
    try {
      child.kill();
    } catch {
      done();
    }
  });
}

export async function startOmniSidecar(options: StartOmniSidecarOptions = {}): Promise<OmniSidecarState> {
  if (startPromise) return startPromise;
  lastStartOptions = options;

  const run = async (): Promise<OmniSidecarState> => {
    const env = options.env || process.env;
    const dataDir = options.dataDir ? path.resolve(options.dataDir) : resolveOmniDataDir(env);
    const preferredGateway = options.gatewayPort ?? Number(env.OMNISWARM_GATEWAY_PORT || DEFAULT_OMNI_GATEWAY_PORT);
    const preferredMcp = options.mcpPort ?? Number(env.OMNISWARM_MCP_PORT || DEFAULT_OMNI_MCP_PORT);
    const preferredAdmin = options.adminPort ?? Number(env.OMNISWARM_ADMIN_PORT || DEFAULT_OMNI_ADMIN_PORT);
    const binaryPath = resolveOmniBinaryPath({
      binaryPath: options.binaryPath,
      resourcesPath: options.resourcesPath,
      dataDir,
      env,
    });

    // If already running/reused on the same target, verify health before spawning anything new.
    if (state.status === 'running' || state.status === 'reused') {
      const alive = await probeOmniSwarm(state.adminPort, state.gatewayPort, 600);
      if (alive.healthy) {
        if (alive.version) state.version = alive.version;
        return getOmniSidecarState();
      }
    }

    // 1. Check if a healthy OmniSwarm daemon is already listening on the preferred loopback ports.
    const existing = await probeOmniSwarm(preferredAdmin, preferredGateway, 800);
    if (existing.healthy) {
      state = {
        status: 'reused',
        managed: false,
        pid: null,
        gatewayPort: preferredGateway,
        adminPort: preferredAdmin,
        mcpPort: preferredMcp,
        dataDir,
        binaryPath,
        version: existing.version,
        startedAt: Date.now(),
      };
      log.info(
        `[OmniSidecar] Reusing existing OmniSwarm on 127.0.0.1 (gateway=${preferredGateway}, admin=${preferredAdmin})`,
      );
      return getOmniSidecarState();
    }

    // 2. Ensure binary exists before attempting spawn.
    if (!binaryPath) {
      state = {
        status: 'error',
        managed: false,
        pid: null,
        gatewayPort: preferredGateway,
        adminPort: preferredAdmin,
        mcpPort: preferredMcp,
        dataDir,
        binaryPath: '',
        error: 'OmniSwarm binary not found',
      };
      log.warn('[OmniSidecar] OmniSwarm binary not found; sidecar not started.');
      return getOmniSidecarState();
    }

    // 3. Resolve port conflicts with non-OmniSwarm processes by picking free loopback ports.
    const { gatewayPort, mcpPort, adminPort } = await resolveAvailablePorts(
      preferredGateway,
      preferredMcp,
      preferredAdmin,
    );

    try {
      fs.mkdirSync(dataDir, { recursive: true });
    } catch (error) {
      state = {
        status: 'error',
        managed: false,
        pid: null,
        gatewayPort,
        adminPort,
        mcpPort,
        dataDir,
        binaryPath,
        error: `Failed to prepare OmniSwarm data directory: ${error instanceof Error ? error.message : String(error)}`,
      };
      return getOmniSidecarState();
    }

    const args = [
      'serve',
      '--no-swarm',
      '--data-dir',
      dataDir,
      '--gateway-port',
      String(gatewayPort),
      '--mcp-port',
      String(mcpPort),
      '--admin-port',
      String(adminPort),
    ];

    state = {
      status: 'starting',
      managed: true,
      pid: null,
      gatewayPort,
      adminPort,
      mcpPort,
      dataDir,
      binaryPath,
    };

    const spawnImpl = options.spawnFn || spawn;
    let child: ChildProcess;
    try {
      child = spawnImpl(binaryPath, args, {
        windowsHide: true,
        stdio: 'ignore',
      });
    } catch (error) {
      state = {
        ...state,
        status: 'error',
        managed: false,
        pid: null,
        error: `Failed to spawn OmniSwarm: ${error instanceof Error ? error.message : String(error)}`,
      };
      return getOmniSidecarState();
    }

    managedChild = child;
    state.pid = child.pid ?? null;

    let earlyExit: string | null = null;
    child.once('error', (err) => {
      earlyExit = err.message || 'Process error';
      if (managedChild === child) {
        managedChild = null;
        state = { ...state, status: 'error', managed: false, pid: null, error: earlyExit };
      }
    });
    child.once('exit', (code, signal) => {
      earlyExit = `OmniSwarm exited unexpectedly (code=${code ?? 'null'}, signal=${signal ?? 'null'})`;
      if (managedChild === child) {
        managedChild = null;
        state = {
          ...state,
          status: state.status === 'starting' ? 'error' : 'stopped',
          managed: false,
          pid: null,
          ...(state.status === 'starting' ? { error: earlyExit } : {}),
        };
      }
    });

    const readyTimeoutMs = options.readyTimeoutMs ?? 10_000;
    const pollIntervalMs = options.pollIntervalMs ?? 150;
    const deadline = Date.now() + readyTimeoutMs;

    while (Date.now() < deadline) {
      if (earlyExit) break;
      const probe = await probeOmniSwarm(adminPort, gatewayPort, Math.min(800, Math.max(200, deadline - Date.now())));
      if (probe.healthy) {
        state = {
          status: 'running',
          managed: true,
          pid: child.pid ?? null,
          gatewayPort,
          adminPort,
          mcpPort,
          dataDir,
          binaryPath,
          version: probe.version,
          startedAt: Date.now(),
        };
        log.info(
          `[OmniSidecar] Started managed OmniSwarm (pid=${state.pid}, gateway=${gatewayPort}, admin=${adminPort}, mcp=${mcpPort})`,
        );
        return getOmniSidecarState();
      }
      await sleep(pollIntervalMs);
    }

    // Startup timed out or exited early: cleanly terminate our child if still alive.
    if (managedChild === child) {
      managedChild = null;
      await killManagedProcess(child);
    }
    state = {
      ...state,
      status: 'error',
      managed: false,
      pid: null,
      error: earlyExit || `OmniSwarm failed to become healthy within ${readyTimeoutMs}ms`,
    };
    log.warn(`[OmniSidecar] ${state.error}`);
    return getOmniSidecarState();
  };

  startPromise = run().finally(() => {
    startPromise = null;
  });
  return startPromise;
}

export async function stopOmniSidecar(): Promise<void> {
  if (!managedChild) {
    // Never terminate an unmanaged/reused external OmniSwarm process.
    if (state.managed) {
      state = { ...state, status: 'stopped', managed: false, pid: null };
    }
    return;
  }
  const child = managedChild;
  managedChild = null;
  await killManagedProcess(child);
  state = {
    ...state,
    status: 'stopped',
    managed: false,
    pid: null,
    error: undefined,
  };
  log.info('[OmniSidecar] Stopped managed OmniSwarm process.');
}

export async function restartOmniSidecar(options?: StartOmniSidecarOptions): Promise<OmniSidecarState> {
  await stopOmniSidecar();
  return startOmniSidecar(options ?? lastStartOptions);
}

export async function omniAdminFetch<T = unknown>(
  method: string,
  routePath: string,
  body?: unknown,
  options: OmniFetchOptions = {},
): Promise<OmniFetchResult<T>> {
  const adminPort = options.adminPort ?? state.adminPort ?? DEFAULT_OMNI_ADMIN_PORT;
  const dataDir = options.dataDir ?? state.dataDir ?? resolveOmniDataDir();
  const token = options.token ?? readOmniToken(dataDir, 'admin-token.txt');
  const headers: Record<string, string> = { ...(options.headers || {}) };
  if (token && !headers['X-Admin-Token'] && !headers['x-admin-token']) {
    headers['X-Admin-Token'] = token;
  }
  const result = await loopbackHttpJson<T>(adminPort, method, routePath, body, headers, options.timeoutMs ?? 5000);
  if (!result.ok) {
    log.debug(
      `[OmniSidecar] Admin ${method.toUpperCase()} ${routePath} failed (status=${result.status}, token=${maskOmniToken(token) || 'missing'})`,
    );
  }
  return result;
}

export async function omniGatewayFetch<T = unknown>(
  method: string,
  routePath: string,
  body?: unknown,
  options: OmniFetchOptions = {},
): Promise<OmniFetchResult<T>> {
  const gatewayPort = options.gatewayPort ?? state.gatewayPort ?? DEFAULT_OMNI_GATEWAY_PORT;
  const dataDir = options.dataDir ?? state.dataDir ?? resolveOmniDataDir();
  const token = options.token ?? readOmniToken(dataDir, 'secret-token.txt');
  const headers: Record<string, string> = { ...(options.headers || {}) };
  if (token && !headers.Authorization && !headers.authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  const result = await loopbackHttpJson<T>(gatewayPort, method, routePath, body, headers, options.timeoutMs ?? 5000);
  if (!result.ok) {
    log.debug(
      `[OmniSidecar] Gateway ${method.toUpperCase()} ${routePath} failed (status=${result.status}, token=${maskOmniToken(token) || 'missing'})`,
    );
  }
  return result;
}

/** Reset internal module state between unit tests (never kills external processes). */
export async function _resetOmniSidecarForTests(): Promise<void> {
  await stopOmniSidecar();
  state = createInitialState();
  lastStartOptions = undefined;
}
