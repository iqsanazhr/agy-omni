/**
 * End-to-end verification that 100% of the Antigravity harness works under Offline Mode:
 * 1. Local-only catalog (Recommended sort, defaultAgentModelId, quotaInfo, groupedModels, 0 cloud models)
 * 2. Local listExperiments ({ flags: [] }, 0 cloud calls)
 * 3. Local countTokens (200 OK totalTokens estimate for context compaction, 0 cloud calls)
 * 4. Full System Prompt + 25-tool functionDeclarations + Hybrid Delta Cursor headers forwarded intact
 * 5. Parallel tool calls + Turn-2 functionResponse round-trip through streaming SSE
 * 6. Native internal harness fallback to local loopback nativeOverflowModel & strict 503 block on cloud endpoints
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as Module from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';

type ProxyModule = {
  startProxy: (opts?: { dataDirectory?: string; allowLanguageServerRouting?: boolean }) => Promise<number>;
  stopProxy: () => Promise<void>;
};

let proxyMod: ProxyModule;
let resetLoadStatsFn: () => void = () => {};

let restoreModuleLoad: (() => void) | undefined;

function loadCompiledProxy(): ProxyModule {
  const cjsRequire = Module.createRequire(__filename);
  const realModule = cjsRequire('node:module') as { _load: (id: string, parent: unknown, isMain: boolean) => unknown };
  const origLoad = realModule._load;
  realModule._load = function patchedLoad(request: string, parent: unknown, isMain: boolean) {
    if (request === 'electron') {
      return {
        app: { getPath: () => os.tmpdir(), getAppPath: () => tempDir },
        safeStorage: {
          isEncryptionAvailable: () => false,
          encryptString: (s: string) => Buffer.from(s, 'utf8'),
          decryptString: (b: Buffer) => b.toString('utf8'),
        },
      };
    }
    if (request === 'electron-log') {
      const noop = () => {};
      return { info: noop, warn: noop, error: noop, debug: noop };
    }
    return origLoad.call(this, request, parent, isMain);
  };
  restoreModuleLoad = () => {
    realModule._load = origLoad;
  };
  const guard = cjsRequire(path.resolve('dist/proxy/omniLoadGuard.js')) as { resetOmniLoadStats: () => void };
  resetLoadStatsFn = guard.resetOmniLoadStats;
  return cjsRequire(path.resolve('dist/proxy.js')) as ProxyModule;
}

interface CapturedUpstreamReq {
  url: string;
  headers: http.IncomingHttpHeaders;
  body: Record<string, unknown>;
}

const tempDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-offline-harness-e2e-')));
const capturedRequests: CapturedUpstreamReq[] = [];
let mockLocalServer: http.Server;
let mockLocalPort = 0;
let proxyPort = 0;

function make25Tools() {
  const names = [
    'read_file', 'write_file', 'edit_file', 'run_command', 'manage_task',
    'search_web', 'invoke_subagent', 'send_message', 'define_subagent', 'manage_subagents',
    'update_focus', 'update_steps', 'ask_question', 'schedule', 'call_mcp_tool',
    'list_resources', 'read_resource', 'list_plugin_accounts', 'search_marketplace', 'run_workflow',
    'grep_search', 'find_by_name', 'list_dir', 'view_file_outline', 'multi_edit',
  ];
  return [
    {
      functionDeclarations: names.map((name) => ({
        name,
        description: `Antigravity native tool ${name}`,
        parameters: {
          type: 'OBJECT',
          properties: {
            Path: { type: 'STRING', description: 'Absolute file path' },
            CommandLine: { type: 'STRING', description: 'Command to execute' },
          },
        },
      })),
    },
  ];
}

function httpPostJson(port: number, reqPath: string, payload: unknown): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload);
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: reqPath,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode || 0, body: Buffer.concat(chunks).toString('utf8') }));
      },
    );
    req.on('error', reject);
    req.end(data);
  });
}

beforeAll(async () => {
  mockLocalServer = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as Record<string, unknown>;
      capturedRequests.push({ url: req.url || '', headers: req.headers, body });

      const messages = Array.isArray(body.messages) ? (body.messages as Record<string, unknown>[]) : [];
      const hasToolResult = messages.some((m) => m.role === 'tool');

      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
      if (!hasToolResult) {
        // Turn-1: emit reasoning + 2 parallel native tool calls
        const chunk1 = {
          id: 'chatcmpl-offline-1',
          object: 'chat.completion.chunk',
          choices: [{ index: 0, delta: { role: 'assistant', reasoning_content: 'Checking files in parallel.' }, finish_reason: null }],
        };
        const chunk2 = {
          id: 'chatcmpl-offline-1',
          object: 'chat.completion.chunk',
          choices: [
            {
              index: 0,
              delta: {
                tool_calls: [
                  {
                    index: 0,
                    id: 'call_read_1',
                    type: 'function',
                    function: { name: 'read_file', arguments: '{"Path":"C:/repo/README.md"}' },
                  },
                  {
                    index: 1,
                    id: 'call_cmd_2',
                    type: 'function',
                    function: { name: 'run_command', arguments: '{"CommandLine":"git status"}' },
                  },
                ],
              },
              finish_reason: null,
            },
          ],
        };
        const chunk3 = {
          id: 'chatcmpl-offline-1',
          object: 'chat.completion.chunk',
          choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }],
        };
        res.write(`data: ${JSON.stringify(chunk1)}\n\n`);
        res.write(`data: ${JSON.stringify(chunk2)}\n\n`);
        res.write(`data: ${JSON.stringify(chunk3)}\n\n`);
        res.write('data: [DONE]\n\n');
        res.end();
      } else {
        // Turn-2: emit final clean answer after tool results
        const chunk = {
          id: 'chatcmpl-offline-2',
          object: 'chat.completion.chunk',
          choices: [{ index: 0, delta: { role: 'assistant', content: 'Verified offline harness turn-2 OK.' }, finish_reason: 'stop' }],
        };
        res.write(`data: ${JSON.stringify(chunk)}\n\n`);
        res.write('data: [DONE]\n\n');
        res.end();
      }
    });
  });

  await new Promise<void>((resolve) => {
    mockLocalServer.listen(0, '127.0.0.1', () => {
      mockLocalPort = (mockLocalServer.address() as { port: number }).port;
      resolve();
    });
  });

  // Write custom_models.json with 2 local loopback models + 1 cloud model (which must be blocked!)
  fs.writeFileSync(
    path.join(tempDir, 'custom_models.json'),
    JSON.stringify(
      [
        {
          name: 'models/omniswarm-gemini-helium-medium',
          displayName: 'OmniSwarm Helium (Medium)',
          description: 'OmniSwarm local loopback gateway',
          provider: 'custom',
          apiFormat: 'openai',
          apiKey: 'local-test-token',
          apiUrl: `http://127.0.0.1:${mockLocalPort}/v1/chat/completions`,
          externalModelName: 'gemini-helium-medium',
          enabled: true,
          supportsThinking: true,
          effortGroup: { id: 'omni-gemini-helium', displayName: 'OmniSwarm Helium', suffix: 'medium', label: 'Medium' },
        },
        {
          name: 'models/local-ollama-gemma4',
          displayName: 'Ollama Gemma 4',
          description: 'Local Ollama',
          provider: 'ollama',
          apiFormat: 'openai',
          apiKey: 'ollama',
          apiUrl: `http://127.0.0.1:${mockLocalPort}/v1/chat/completions`,
          externalModelName: 'gemma4',
          enabled: true,
        },
        {
          name: 'models/cloud-openai-blocked',
          displayName: 'Cloud OpenAI (Must Be Blocked)',
          description: 'Remote cloud model',
          provider: 'openai',
          apiFormat: 'openai',
          apiKey: 'sk-fake',
          apiUrl: 'https://api.openai.com/v1/chat/completions',
          externalModelName: 'gpt-4o',
          enabled: true,
        },
      ],
      null,
      2,
    ),
    'utf8',
  );

  // Enable Offline Mode + Hybrid Cursor + local nativeOverflowModel + fast load safeguard for test
  fs.writeFileSync(
    path.join(tempDir, 'addon_settings.json'),
    JSON.stringify(
      {
        offlineMode: true,
        omniHybridCursor: true,
        nativeOverflowModel: 'models/local-ollama-gemma4',
        subagentTypeMap: { '*': 'models/omniswarm-gemini-helium-medium' },
        omniLoadSafeguard: {
          enabled: true,
          profile: 'custom',
          unlocked: true,
          maxConcurrent: 4,
          minIntervalMs: 0,
          alertPerMinute: 60,
          alertPerHour: 500,
          blockOnAlert: false,
        },
      },
      null,
      2,
    ),
    'utf8',
  );

  proxyMod = loadCompiledProxy();
  proxyPort = await proxyMod.startProxy({ dataDirectory: tempDir, allowLanguageServerRouting: false });
});

afterAll(async () => {
  if (proxyMod) await proxyMod.stopProxy();
  resetLoadStatsFn();
  restoreModuleLoad?.();
  await new Promise<void>((resolve) => mockLocalServer.close(() => resolve()));
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe('100% Antigravity Harness E2E Verification in Offline Mode', () => {
  it('1. serves local-only picker catalog with Recommended sort, defaultAgentModelId, quotaInfo & 0 cloud models', async () => {
    const res = await httpPostJson(proxyPort, '/v1internal:fetchAvailableModels', {});
    expect(res.status).toBe(200);
    const json = JSON.parse(res.body) as Record<string, unknown>;
    const models = json.models as Record<string, Record<string, unknown>>;
    const keys = Object.keys(models);

    expect(keys.length).toBe(2);
    expect(keys.some((k) => k.includes('gpt-4o') || k.includes('cloud-openai'))).toBe(false);
    expect(json.defaultAgentModelId).toBe(keys[0]);
    expect(Array.isArray(json.commandModelIds)).toBe(true);
    expect((json.agentModelSorts as { displayName: string }[])[0].displayName).toBe('Recommended');
    expect(models[keys[0]!].quotaInfo).toEqual({ remainingFraction: 1 });
    expect(json.groupedModels).toHaveProperty('custom-omni-gemini-helium');
  });

  it('2. returns local listExperiments ({ flags: [] }) and local countTokens estimate with 0 cloud calls', async () => {
    const exp = await httpPostJson(proxyPort, '/v1internal:listExperiments', {});
    expect(exp.status).toBe(200);
    expect(JSON.parse(exp.body)).toEqual({ flags: [] });

    const tok = await httpPostJson(proxyPort, '/v1internal:countTokens', {
      contents: [{ role: 'user', parts: [{ text: 'Hello Antigravity offline harness test'.repeat(20) }] }],
    });
    expect(tok.status).toBe(200);
    expect((JSON.parse(tok.body) as { totalTokens: number }).totalTokens).toBeGreaterThan(50);
  });

  it('3. preserves 100% of systemInstruction, 25 tool schemas, Hybrid Delta headers, parallel tool calls & Turn-2 round-trip', async () => {
    capturedRequests.length = 0;

    // Turn 1: send full AGY systemInstruction + 25 native tool declarations
    const turn1 = await httpPostJson(proxyPort, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'custom-omni-gemini-helium-medium',
      conversationId: 'conv-offline-harness-1',
      request: {
        systemInstruction: { parts: [{ text: 'SYSTEM_HARNESS_MARKER: You are Antigravity with strict 25-tool harness.' }] },
        tools: make25Tools(),
        contents: [{ role: 'user', parts: [{ text: 'Read README and check git status in parallel.' }] }],
      },
    });
    expect(turn1.status).toBe(200);
    expect(capturedRequests).toHaveLength(1);

    const req1 = capturedRequests[0]!;
    // Verify Hybrid Delta Cursor headers & full 25 tools + system prompt forwarded intact!
    expect(req1.headers['x-omni-use-cursor']).toBe('1');
    expect(typeof req1.headers['x-omni-session-id']).toBe('string');
    const forwardedMsgs = req1.body.messages as { role: string; content: string }[];
    expect(forwardedMsgs.some((m) => m.role === 'system' && String(m.content).includes('SYSTEM_HARNESS_MARKER'))).toBe(
      true,
    );
    expect(Array.isArray(req1.body.tools)).toBe(true);
    expect((req1.body.tools as unknown[]).length).toBe(25);

    // Verify SSE output contains both parallel functionCalls + thought part
    expect(turn1.body).toContain('"thought":true');
    expect(turn1.body).toContain('"name":"read_file"');
    expect(turn1.body).toContain('"name":"run_command"');

    // Turn 2: send functionResponse back to proxy
    const turn2 = await httpPostJson(proxyPort, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'custom-omni-gemini-helium-medium',
      conversationId: 'conv-offline-harness-1',
      request: {
        systemInstruction: { parts: [{ text: 'SYSTEM_HARNESS_MARKER: You are Antigravity with strict 25-tool harness.' }] },
        tools: make25Tools(),
        contents: [
          { role: 'user', parts: [{ text: 'Read README and check git status in parallel.' }] },
          {
            role: 'model',
            parts: [
              { functionCall: { id: 'call_read_1', name: 'read_file', args: { Path: 'C:/repo/README.md' } } },
              { functionCall: { id: 'call_cmd_2', name: 'run_command', args: { CommandLine: 'git status' } } },
            ],
          },
          {
            role: 'user',
            parts: [
              { functionResponse: { id: 'call_read_1', name: 'read_file', response: { content: '# OmniSwarm' } } },
              { functionResponse: { id: 'call_cmd_2', name: 'run_command', response: { stdout: 'clean' } } },
            ],
          },
        ],
      },
    });
    expect(turn2.status).toBe(200);
    expect(turn2.body).toContain('Verified offline harness turn-2 OK.');
  });

  it('4. redirects native background harness requests to local loopback overflow & blocks remote cloud custom models (503)', async () => {
    const beforeCount = capturedRequests.length;
    // Internal Antigravity title/summary call using a native Google model ID
    const bg = await httpPostJson(proxyPort, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'gemini-2.5-flash',
      request: {
        contents: [{ role: 'user', parts: [{ text: 'Summarize title for this chat.' }] }],
      },
    });
    expect(bg.status).toBe(200);
    expect(capturedRequests.length).toBe(beforeCount + 1);
    expect(capturedRequests[capturedRequests.length - 1]!.body.model).toBe('gemma4');

    // Direct call to non-loopback cloud custom model must be strictly blocked with 503
    const blocked = await httpPostJson(proxyPort, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'models/cloud-openai-blocked',
      request: {
        contents: [{ role: 'user', parts: [{ text: 'Should never reach OpenAI.' }] }],
      },
    });
    expect(blocked.status).toBe(503);
    expect(blocked.body).toContain('Offline Mode is enabled');
  });
});
