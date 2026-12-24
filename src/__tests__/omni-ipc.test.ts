import { afterEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { createOmniActions, type OmniIpcDeps } from '../omniIpc';
import { ADDON_SETTINGS_FILE } from '../addonSettings';
import { maskOmniToken, type OmniFetchResult, type OmniSidecarState } from '../omniSidecar';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-omni-ipc-test-')));
  tempDirs.push(dir);
  return dir;
}

function okResult<T>(payload: T): OmniFetchResult<T> {
  return { ok: true, status: 200, data: payload };
}

function baseSidecarState(overrides: Partial<OmniSidecarState> = {}): OmniSidecarState {
  return {
    status: 'running',
    managed: true,
    pid: 4321,
    gatewayPort: 8081,
    adminPort: 8768,
    mcpPort: 8767,
    dataDir: 'C:\\mock\\omniswarm-data',
    binaryPath: 'C:\\mock\\omniswarm.exe',
    version: '0.9.5',
    startedAt: 1_700_000_000_000,
    ...overrides,
  };
}

const RAW_GATEWAY_SECRET = 'omni_secret_gateway_raw_9876543210';
const RAW_ADMIN_SECRET = 'omni_secret_admin_raw_1234567890';
const EMPTY_OBJ = {};

function createTestFixture(overrides: Partial<OmniIpcDeps> = {}) {
  const configDir = makeTempDir();
  let sidecarState = baseSidecarState();
  const clipboardWrites: string[] = [];

  const adminFetch = vi.fn(
    async <T = unknown>(_method: string, _routePath: string, _body?: unknown): Promise<OmniFetchResult<T>> =>
      okResult({ ok: true } as T),
  );
  const gatewayFetch = vi.fn(
    async <T = unknown>(_method: string, _routePath: string, _body?: unknown): Promise<OmniFetchResult<T>> =>
      okResult({ ok: true } as T),
  );
  const startSidecar = vi.fn(async () => {
    sidecarState = baseSidecarState({ status: 'running', pid: 5555 });
    return sidecarState;
  });
  const restartSidecar = vi.fn(async () => {
    sidecarState = baseSidecarState({ status: 'running', pid: 6666 });
    return sidecarState;
  });
  const syncModels = vi.fn(async () => ({ synced: 3, updated: 1, skipped: false }));
  const readToken = vi.fn((_dataDir: string, filename: 'admin-token.txt' | 'secret-token.txt') =>
    filename === 'admin-token.txt' ? RAW_ADMIN_SECRET : RAW_GATEWAY_SECRET,
  );

  const actions = createOmniActions({
    configDir,
    getSidecarState: () => sidecarState,
    startSidecar,
    restartSidecar,
    adminFetch,
    gatewayFetch,
    readToken,
    maskToken: maskOmniToken,
    syncModels,
    fs,
    writeClipboard: (text: string) => {
      clipboardWrites.push(text);
    },
    ...overrides,
  });

  return {
    configDir,
    actions,
    adminFetch,
    gatewayFetch,
    startSidecar,
    restartSidecar,
    syncModels,
    readToken,
    clipboardWrites,
    setSidecarState: (next: OmniSidecarState) => {
      sidecarState = next;
    },
  };
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('createOmniActions (omni:* IPC handlers)', () => {
  it('handles engine status, restart, doctor, gateway status, and model sync', async () => {
    const f = createTestFixture();

    const status = (await f.actions['omni:engine-status']()) as Record<string, unknown>;
    expect(status).toMatchObject({ ok: true, status: 'running', pid: 4321, gatewayPort: 8081 });

    const restarted = (await f.actions['omni:engine-restart']()) as Record<string, unknown>;
    expect(f.restartSidecar).toHaveBeenCalledTimes(1);
    expect(f.syncModels).toHaveBeenCalledWith({
      configDir: f.configDir,
      dataDir: 'C:\\mock\\omniswarm-data',
      gatewayPort: 8081,
    });
    expect(restarted).toMatchObject({ ok: true, success: true, pid: 6666 });

    // When stopped, engine-restart uses startSidecar
    f.setSidecarState(baseSidecarState({ status: 'stopped', pid: null, managed: false }));
    const started = (await f.actions['omni:engine-restart']()) as Record<string, unknown>;
    expect(f.startSidecar).toHaveBeenCalledTimes(1);
    expect(started).toMatchObject({ ok: true, pid: 5555 });

    // Doctor checks sidecar, gateway, admin health, admin auth, and tokens (masked only)
    const doctor = (await f.actions['omni:engine-doctor']()) as { ok: boolean; checks: { id: string; ok: boolean }[] };
    expect(doctor.ok).toBe(true);
    const checkIds = doctor.checks.map((entry) => entry.id);
    expect(checkIds).toEqual([
      'sidecar',
      'gateway',
      'admin-health',
      'admin-auth',
      'tokens',
    ]);
    expect(JSON.stringify(doctor)).not.toContain(RAW_GATEWAY_SECRET);
    expect(JSON.stringify(doctor)).not.toContain(RAW_ADMIN_SECRET);
    expect(JSON.stringify(doctor)).toContain(maskOmniToken(RAW_GATEWAY_SECRET));

    // Gateway status
    f.adminFetch.mockResolvedValueOnce(
      okResult({ gateway_port: 8081, active_transport: 'native_cdp', accounts_in_pool: 2 }),
    );
    const gw = (await f.actions['omni:gateway-status']()) as Record<string, unknown>;
    expect(f.adminFetch).toHaveBeenLastCalledWith('GET', '/api/gateway/status');
    expect(gw).toMatchObject({ ok: true, active_transport: 'native_cdp', accounts_in_pool: 2 });

    // Models sync
    const synced = (await f.actions['omni:models-sync']()) as Record<string, unknown>;
    expect(synced).toMatchObject({ ok: true, count: 4, synced: 3, updated: 1, skipped: false });
  });

  it('routes all account endpoints with expected methods, paths, and 310000ms login timeout', async () => {
    const f = createTestFixture();

    await f.actions['omni:accounts-list']();
    expect(f.adminFetch).toHaveBeenLastCalledWith('GET', '/api/accounts');

    await f.actions['omni:accounts-login']({ label: 'Work' });
    expect(f.adminFetch).toHaveBeenLastCalledWith(
      'POST',
      '/api/native-engine/login',
      { label: 'Work', new_account: true },
      { timeoutMs: 310_000 },
    );

    // Explicit account_id re-login must NOT force new_account: true
    await f.actions['omni:accounts-login']({ account_id: 'acc-existing' });
    expect(f.adminFetch).toHaveBeenLastCalledWith(
      'POST',
      '/api/native-engine/login',
      { account_id: 'acc-existing' },
      { timeoutMs: 310_000 },
    );

    await f.actions['omni:accounts-add-cookie']({ secure_1psid: 'cookie-val', label: 'Personal' });
    expect(f.adminFetch).toHaveBeenLastCalledWith('POST', '/api/accounts', {
      secure_1psid: 'cookie-val',
      label: 'Personal',
      raw: '__Secure-1PSID=cookie-val',
      cookie: '__Secure-1PSID=cookie-val',
    });

    await f.actions['omni:accounts-patch']({ id: 'acc/1', enabled: false, max_concurrency: 4 });
    expect(f.adminFetch).toHaveBeenLastCalledWith('PATCH', '/api/accounts/acc%2F1', {
      enabled: false,
      max_concurrency: 4,
    });

    await f.actions['omni:accounts-delete']({ id: 'acc-1' });
    expect(f.adminFetch).toHaveBeenLastCalledWith('DELETE', '/api/accounts/acc-1');

    await f.actions['omni:accounts-sync']({ id: 'acc-1' });
    expect(f.adminFetch).toHaveBeenLastCalledWith('POST', '/api/accounts/acc-1/sync', undefined, { timeoutMs: 30_000 });

    await f.actions['omni:accounts-clear-cooldown']({ id: 'acc-1' });
    expect(f.adminFetch).toHaveBeenLastCalledWith('POST', '/api/accounts/acc-1/clear-cooldown');

    await f.actions['omni:accounts-verify-all']();
    expect(f.adminFetch).toHaveBeenLastCalledWith('POST', '/api/accounts/verify-all', undefined, { timeoutMs: 60_000 });

    // Missing ID validation
    const invoke = (ch: string, arg?: unknown) => f.actions[ch](arg);
    expect(await invoke('omni:accounts-patch', EMPTY_OBJ)).toMatchObject({ ok: false });
    expect(await invoke('omni:accounts-delete', EMPTY_OBJ)).toMatchObject({ ok: false });
    expect(await invoke('omni:accounts-sync', EMPTY_OBJ)).toMatchObject({ ok: false });
    expect(await invoke('omni:accounts-clear-cooldown', EMPTY_OBJ)).toMatchObject({ ok: false });
  });

  it('fetches quota via omniGatewayFetch with refresh=1 default and optional refresh=false', async () => {
    const f = createTestFixture();
    f.gatewayFetch.mockResolvedValueOnce(okResult({ synced_at: 123, checked_at: 456, accounts: [{ id: 'acc-1' }] }));

    const res = (await f.actions['omni:quota-get']()) as Record<string, unknown>;
    expect(f.gatewayFetch).toHaveBeenCalledWith('GET', '/v1/quota?refresh=1', undefined, { timeoutMs: 16_000 });
    expect(res).toMatchObject({ ok: true, synced_at: 123, checked_at: 456, accounts: [{ id: 'acc-1' }] });

    f.gatewayFetch.mockResolvedValueOnce(okResult({ synced_at: 124, checked_at: 457, accounts: [] }));
    await f.actions['omni:quota-get']({ refresh: false });
    expect(f.gatewayFetch).toHaveBeenLastCalledWith('GET', '/v1/quota', undefined, { timeoutMs: 12_000 });
  });

  it('routes custom provider CRUD and scan endpoints', async () => {
    const f = createTestFixture();

    await f.actions['omni:providers-list']();
    expect(f.adminFetch).toHaveBeenLastCalledWith('GET', '/api/custom-providers');

    await f.actions['omni:providers-scan']({ base_url: 'https://api.deepseek.com/v1', api_key: 'env:DEEPSEEK_API_KEY' });
    expect(f.adminFetch).toHaveBeenLastCalledWith(
      'POST',
      '/api/custom-providers/scan',
      { base_url: 'https://api.deepseek.com/v1', api_key: 'env:DEEPSEEK_API_KEY' },
      { timeoutMs: 25_000 },
    );
    await f.actions['omni:providers-upsert']({ name: 'DeepSeek', base_url: 'https://api.deepseek.com/v1' });
    expect(f.adminFetch).toHaveBeenLastCalledWith('POST', '/api/custom-providers', {
      name: 'DeepSeek',
      base_url: 'https://api.deepseek.com/v1',
    });

    await f.actions['omni:providers-delete']({ id: 'prov-1' });
    expect(f.adminFetch).toHaveBeenLastCalledWith('DELETE', '/api/custom-providers/prov-1');

    expect(await f.actions['omni:providers-delete'](EMPTY_OBJ)).toMatchObject({ ok: false });
  });

  it('reads and atomically writes addon_settings.json for routing and optionally updates gateway routing', async () => {
    const f = createTestFixture();
    const settingsFile = path.join(f.configDir, ADDON_SETTINGS_FILE);
    fs.writeFileSync(
      settingsFile,
      JSON.stringify({
        hiddenNativeModels: ['MODEL_NATIVE_X'],
        modelAliases: { '@fast': 'models/omniswarm-helium-task' },
      }),
      'utf8',
    );

    const saved = (await f.actions['omni:routing-save']({
      subagentTypeMap: { '*': 'models/omniswarm-helium-task', browser: 'inherit' },
      subagentTierMap: { flash: 'models/omniswarm-helium-task' },
      nativeOverflowModel: 'models/omniswarm-helium-task',
      omniHybridCursor: true,
      routing_strategy: 'round_robin',
      pinned_account_id: null,
    })) as Record<string, unknown>;

    expect(saved.ok).toBe(true);
    expect(f.adminFetch).toHaveBeenCalledWith('PUT', '/api/gateway/routing', {
      routing_strategy: 'round_robin',
      pinned_account_id: null,
    });

    // Verify atomic write preserved existing unrelated keys and left no .tmp files behind
    const disk = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
    expect(disk).toEqual({
      hiddenNativeModels: ['MODEL_NATIVE_X'],
      modelAliases: { '@fast': 'models/omniswarm-helium-task' },
      subagentTypeMap: { '*': 'models/omniswarm-helium-task', browser: 'inherit' },
      subagentTierMap: { flash: 'models/omniswarm-helium-task' },
      nativeOverflowModel: 'models/omniswarm-helium-task',
      omniHybridCursor: true,
    });
    expect(fs.readdirSync(f.configDir).filter((name) => name.endsWith('.tmp'))).toEqual([]);

    // Read back via omni:routing-get
    f.adminFetch.mockResolvedValueOnce(okResult({ routing_strategy: 'round_robin', pinned_account_id: null }));
    const loaded = (await f.actions['omni:routing-get']()) as Record<string, unknown>;
    expect(loaded).toMatchObject({
      ok: true,
      omniHybridCursor: true,
      nativeOverflowModel: 'models/omniswarm-helium-task',
      routing_strategy: 'round_robin',
      pinned_account_id: null,
    });
  });

  it('masks all tokens in security-status, copies raw tokens via main-process clipboard, and never leaks secrets on MCP rotation', async () => {
    const f = createTestFixture();
    f.adminFetch.mockResolvedValueOnce(
      okResult({
        fail2ban: { tracked_count: 1, banned_count: 0 },
        mcp_hardening: { exposure_mode: 'compact' },
        tunnel: { active: false, url: null },
        // Even if an upstream response included a raw token field, it must be stripped
        mcp_token: RAW_GATEWAY_SECRET,
      }),
    );

    const sec = (await f.actions['omni:security-status']()) as Record<string, unknown>;
    expect(f.adminFetch).toHaveBeenCalledWith('GET', '/api/security/status');
    expect(sec).toMatchObject({
      ok: true,
      gatewayPort: 8081,
      adminPort: 8768,
      mcpPort: 8767,
      tokens: {
        gateway: maskOmniToken(RAW_GATEWAY_SECRET),
        admin: maskOmniToken(RAW_ADMIN_SECRET),
        mcp: maskOmniToken(RAW_GATEWAY_SECRET),
      },
      fail2ban: { tracked_count: 1, banned_count: 0 },
      mcp_hardening: { exposure_mode: 'compact' },
    });
    const secJson = JSON.stringify(sec);
    expect(secJson).not.toContain(RAW_GATEWAY_SECRET);
    expect(secJson).not.toContain(RAW_ADMIN_SECRET);

    // Copy gateway, admin, and mcp tokens into clipboard without returning raw secrets
    const copyGw = (await f.actions['omni:security-copy-token']({ kind: 'gateway' })) as Record<string, unknown>;
    const copyAdmin = (await f.actions['omni:security-copy-token']({ kind: 'admin' })) as Record<string, unknown>;
    const copyMcp = (await f.actions['omni:security-copy-token']({ kind: 'mcp' })) as Record<string, unknown>;
    expect(f.clipboardWrites).toEqual([RAW_GATEWAY_SECRET, RAW_ADMIN_SECRET, RAW_GATEWAY_SECRET]);
    expect(copyGw).toMatchObject({ ok: true, kind: 'gateway', masked: maskOmniToken(RAW_GATEWAY_SECRET) });
    expect(copyAdmin).toMatchObject({ ok: true, kind: 'admin', masked: maskOmniToken(RAW_ADMIN_SECRET) });
    expect(copyMcp).toMatchObject({ ok: true, kind: 'mcp', masked: maskOmniToken(RAW_GATEWAY_SECRET) });
    expect(JSON.stringify([copyGw, copyAdmin, copyMcp])).not.toContain(RAW_GATEWAY_SECRET);
    expect(JSON.stringify([copyGw, copyAdmin, copyMcp])).not.toContain(RAW_ADMIN_SECRET);

    // Invalid token kind is rejected
    expect(await f.actions['omni:security-copy-token']({ kind: 'invalid' })).toMatchObject({ ok: false });

    // Rotate MCP token: POST /api/security/mcp-token, raw token masked before returning
    const rotatedRaw = 'omni_ttl_v1_super_secret_rotated_token_9999';
    f.adminFetch.mockResolvedValueOnce(
      okResult({ token: rotatedRaw, ttl_secs: 1800, scope: 'full', expires_at: 1_700_001_800 }),
    );
    const rotated = (await f.actions['omni:security-rotate-mcp-token']({ ttl: '30m' })) as Record<string, unknown>;
    expect(f.adminFetch).toHaveBeenLastCalledWith('POST', '/api/security/mcp-token', { ttl: '30m' });
    expect(rotated).toMatchObject({
      ok: true,
      ttl_secs: 1800,
      scope: 'full',
      token_masked: maskOmniToken(rotatedRaw),
    });
    expect(rotated).not.toHaveProperty('token');
    expect(JSON.stringify(rotated)).not.toContain(rotatedRaw);
  });
});
