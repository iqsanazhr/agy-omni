/**
 * Electron main-process IPC handlers bridging the Settings UI (`omni:*`) to the
 * embedded OmniSwarm sidecar, local `addon_settings.json`, and main-process clipboard.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  getOmniSidecarState,
  startOmniSidecar,
  restartOmniSidecar,
  omniAdminFetch,
  omniGatewayFetch,
  readOmniToken,
  maskOmniToken,
  type OmniFetchOptions,
  type OmniFetchResult,
  type OmniSidecarState,
  type OmniTokenFile,
  type StartOmniSidecarOptions,
} from './omniSidecar';
import {
  syncOmniSwarmModels,
  type SyncOmniSwarmModelsOptions,
  type SyncOmniSwarmModelsResult,
} from './omniBootstrap';
import {
  ADDON_SETTINGS_FILE,
  readAddonSettings,
  parseAddonSettings,
  defaultOmniLoadSafeguard,
  type AddonSettings,
} from './addonSettings';
import { getOmniLoadSnapshot, resetOmniLoadStats } from './proxy/omniLoadGuard';

export type OmniActionHandler = (...args: unknown[]) => unknown | Promise<unknown>;

export type OmniFsDeps = Pick<
  typeof fs,
  'existsSync' | 'readFileSync' | 'writeFileSync' | 'mkdirSync' | 'renameSync' | 'unlinkSync'
>;

export interface OmniIpcDeps {
  configDir: string;
  getSidecarState?: () => OmniSidecarState;
  startSidecar?: (options?: StartOmniSidecarOptions) => Promise<OmniSidecarState>;
  restartSidecar?: (options?: StartOmniSidecarOptions) => Promise<OmniSidecarState>;
  adminFetch?: <T = unknown>(
    method: string,
    routePath: string,
    body?: unknown,
    options?: OmniFetchOptions,
  ) => Promise<OmniFetchResult<T>>;
  gatewayFetch?: <T = unknown>(
    method: string,
    routePath: string,
    body?: unknown,
    options?: OmniFetchOptions,
  ) => Promise<OmniFetchResult<T>>;
  readToken?: (dataDir: string, filename: OmniTokenFile) => string;
  maskToken?: (token: string) => string;
  syncModels?: (options?: SyncOmniSwarmModelsOptions) => Promise<SyncOmniSwarmModelsResult>;
  fs?: OmniFsDeps;
  writeClipboard?: (text: string) => void;
}

const LOGIN_TIMEOUT_MS = 310_000;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function extractId(payload: unknown): string {
  if (typeof payload === 'string') return payload.trim();
  const rec = asRecord(payload);
  return typeof rec.id === 'string' ? rec.id.trim() : '';
}

function formatAdminResponse(res: OmniFetchResult<unknown>): Record<string, unknown> {
  const data = asRecord(res.data);
  if (!res.ok) {
    return {
      ...data,
      ok: false,
      status: res.status,
      error: res.error || (typeof data.error === 'string' ? data.error : `HTTP ${res.status || 0}`),
    };
  }
  return {
    ...data,
    ok: data.ok !== false,
  };
}

function atomicWriteJson(fsImpl: OmniFsDeps, targetPath: string, data: unknown): void {
  const dir = path.dirname(targetPath);
  fsImpl.mkdirSync(dir, { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  const content = `${JSON.stringify(data, null, 2)}
`;
  try {
    fsImpl.writeFileSync(tmpPath, content, 'utf8');
    fsImpl.renameSync(tmpPath, targetPath);
  } catch (error) {
    try {
      if (fsImpl.existsSync(tmpPath)) fsImpl.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup errors
    }
    throw error;
  }
}

function buildAddonSettingsPayload(existing: AddonSettings, incoming: Record<string, unknown>): Record<string, unknown> {
  const nested = asRecord(incoming.settings);
  const pick = <K extends keyof AddonSettings>(key: K): unknown =>
    key in incoming ? incoming[key] : key in nested ? nested[key] : existing[key];

  const raw: Record<string, unknown> = {
    hiddenNativeModels: pick('hiddenNativeModels'),
    subagentTierMap: pick('subagentTierMap'),
    subagentTypeMap: pick('subagentTypeMap'),
    modelAliases: pick('modelAliases'),
  };

  const overflow = pick('nativeOverflowModel');
  if (typeof overflow === 'string' && overflow.trim()) {
    raw.nativeOverflowModel = overflow.trim();
  }

  const hybrid = pick('omniHybridCursor');
  if (typeof hybrid === 'boolean') {
    raw.omniHybridCursor = hybrid;
  }

  const loadSafeguard = pick('omniLoadSafeguard');
  if (loadSafeguard && typeof loadSafeguard === 'object' && !Array.isArray(loadSafeguard)) {
    raw.omniLoadSafeguard = loadSafeguard;
  }

  const offlineMode = pick('offlineMode');
  if (typeof offlineMode === 'boolean') {
    raw.offlineMode = offlineMode;
  }

  const blockAutoUpdate = pick('blockAutoUpdate');
  if (typeof blockAutoUpdate === 'boolean') {
    raw.blockAutoUpdate = blockAutoUpdate;
  }

  return raw;
}

export function createOmniActions(deps: OmniIpcDeps): Record<string, OmniActionHandler> {
  const configDir = deps.configDir;
  const getSidecarState = deps.getSidecarState ?? getOmniSidecarState;
  const startSidecar = deps.startSidecar ?? startOmniSidecar;
  const restartSidecar = deps.restartSidecar ?? restartOmniSidecar;
  const adminFetch = deps.adminFetch ?? omniAdminFetch;
  const gatewayFetch = deps.gatewayFetch ?? omniGatewayFetch;
  const readToken = deps.readToken ?? readOmniToken;
  const maskToken = deps.maskToken ?? maskOmniToken;
  const syncModels = deps.syncModels ?? syncOmniSwarmModels;
  const fsImpl = deps.fs ?? fs;
  const writeClipboard =
    deps.writeClipboard ??
    ((text: string) => {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const electron = require('electron');
      if (!electron?.clipboard?.writeText) {
        throw new Error('Electron clipboard is unavailable');
      }
      electron.clipboard.writeText(text);
    });

  const settingsPath = path.join(configDir, ADDON_SETTINGS_FILE);

  return {
    'omni:engine-status': () => {
      const state = getSidecarState();
      return {
        ok: state.status === 'running' || state.status === 'reused',
        ...state,
      };
    },

    'omni:engine-restart': async () => {
      const current = getSidecarState();
      const next = current.status === 'stopped' ? await startSidecar() : await restartSidecar();
      const ok = next.status === 'running' || next.status === 'reused';
      if (ok) {
        try {
          await syncModels({
            configDir,
            dataDir: next.dataDir,
            gatewayPort: next.gatewayPort,
          });
        } catch {
          // Non-fatal: return sidecar state even if model sync skips or fails
        }
      }
      return {
        ok,
        success: ok,
        ...next,
      };
    },

    'omni:engine-doctor': async () => {
      const state = getSidecarState();
      const [gwRes, healthRes, statusRes] = await Promise.all([
        gatewayFetch<Record<string, unknown>>('GET', '/', undefined, { timeoutMs: 3000 }),
        adminFetch<Record<string, unknown>>('GET', '/health', undefined, { timeoutMs: 3000 }),
        adminFetch<Record<string, unknown>>('GET', '/api/status', undefined, { timeoutMs: 3000 }),
      ]);

      const gwToken = readToken(state.dataDir, 'secret-token.txt');
      const adminToken = readToken(state.dataDir, 'admin-token.txt');
      const sidecarReady = state.status === 'running' || state.status === 'reused';

      const checks = [
        {
          id: 'sidecar',
          name: 'Sidecar Process',
          ok: sidecarReady,
          status: state.status,
          message: sidecarReady
            ? `${state.managed ? 'Managed' : 'Reused'} (${state.status}${state.version ? ` v${state.version}` : ''})`
            : state.error || `Sidecar is ${state.status}`,
        },
        {
          id: 'gateway',
          name: 'Loopback Gateway',
          ok: gwRes.ok,
          status: gwRes.ok ? 'ok' : 'error',
          message: gwRes.ok
            ? `Listening on 127.0.0.1:${state.gatewayPort}`
            : gwRes.error || `Gateway unreachable on 127.0.0.1:${state.gatewayPort}`,
        },
        {
          id: 'admin-health',
          name: 'Admin Health',
          ok: healthRes.ok,
          status: healthRes.ok ? 'ok' : 'error',
          message: healthRes.ok
            ? `Listening on 127.0.0.1:${state.adminPort}`
            : healthRes.error || `Admin API unreachable on 127.0.0.1:${state.adminPort}`,
        },
        {
          id: 'admin-auth',
          name: 'Admin API Authorization',
          ok: statusRes.ok,
          status: statusRes.ok ? 'ok' : 'error',
          message: statusRes.ok
            ? 'Authorized'
            : statusRes.error || `Admin authorization failed (HTTP ${statusRes.status || 0})`,
        },
        {
          id: 'tokens',
          name: 'Local Tokens',
          ok: Boolean(gwToken && adminToken),
          status: gwToken && adminToken ? 'ok' : 'warn',
          message:
            gwToken && adminToken
              ? `Gateway (${maskToken(gwToken)}), Admin (${maskToken(adminToken)})`
              : 'One or more local OmniSwarm token files are missing',
        },
      ];

      const ok = checks.every((check) => check.ok);
      const passed = checks.filter((check) => check.ok).length;
      return {
        ok,
        success: ok,
        summary: `${passed}/${checks.length} checks passed`,
        checks,
      };
    },

    'omni:gateway-status': async () => {
      const res = await adminFetch<Record<string, unknown>>('GET', '/api/gateway/status');
      return formatAdminResponse(res);
    },

    'omni:models-sync': async () => {
      const state = getSidecarState();
      const result = await syncModels({
        configDir,
        dataDir: state.dataDir,
        gatewayPort: state.gatewayPort,
      });
      return {
        ok: !result.skipped,
        success: !result.skipped,
        count: result.synced + result.updated,
        ...result,
        ...(result.skipped && result.reason ? { error: result.reason } : {}),
      };
    },

    'omni:accounts-list': async () => {
      const res = await adminFetch<Record<string, unknown>>('GET', '/api/accounts');
      return formatAdminResponse(res);
    },

    'omni:accounts-login': async (payload?: unknown) => {
      const incoming = asRecord(payload);
      const hasExplicitTarget =
        (typeof incoming.account_id === 'string' && incoming.account_id.trim().length > 0) ||
        (typeof incoming.profile_id === 'string' && incoming.profile_id.trim().length > 0);
      const body: Record<string, unknown> = { ...incoming };
      if (!hasExplicitTarget && typeof body.new_account !== 'boolean') {
        body.new_account = true;
      }
      const res = await adminFetch<Record<string, unknown>>('POST', '/api/native-engine/login', body, {
        timeoutMs: LOGIN_TIMEOUT_MS,
      });
      const formatted = formatAdminResponse(res);
      if (formatted.ok) {
        const st = getSidecarState();
        try {
          await syncModels({
            configDir,
            dataDir: st.dataDir,
            gatewayPort: st.gatewayPort,
          });
        } catch {
          // Non-fatal: keep login success even if picker sync fails
        }
      }
      return formatted;
    },

    'omni:accounts-add-cookie': async (payload?: unknown) => {
      const incoming = asRecord(payload);
      const body: Record<string, unknown> = { ...incoming };
      const existingRaw =
        (typeof body.raw === 'string' && body.raw.trim()) ||
        (typeof body.cookie === 'string' && body.cookie.trim()) ||
        (typeof body.cookies === 'string' && body.cookies.trim()) ||
        '';
      if (!existingRaw) {
        const parts: string[] = [];
        if (typeof body.secure_1psid === 'string' && body.secure_1psid.trim()) {
          parts.push(`__Secure-1PSID=${body.secure_1psid.trim()}`);
        }
        if (typeof body.secure_1psidts === 'string' && body.secure_1psidts.trim()) {
          parts.push(`__Secure-1PSIDTS=${body.secure_1psidts.trim()}`);
        }
        if (typeof body.secure_1psidcc === 'string' && body.secure_1psidcc.trim()) {
          parts.push(`__Secure-1PSIDCC=${body.secure_1psidcc.trim()}`);
        }
        if (parts.length > 0) {
          const assembled = parts.join('; ');
          body.raw = assembled;
          body.cookie = assembled;
        }
      } else if (typeof body.raw !== 'string' || !body.raw.trim()) {
        body.raw = existingRaw;
      }
      const res = await adminFetch<Record<string, unknown>>('POST', '/api/accounts', body);
      return formatAdminResponse(res);
    },

    'omni:accounts-patch': async (payload?: unknown) => {
      const rec = asRecord(payload);
      const id = extractId(rec);
      if (!id) return { ok: false, error: 'Account ID is required' };
      const patchBody = { ...rec };
      delete patchBody.id;
      const res = await adminFetch<Record<string, unknown>>(
        'PATCH',
        `/api/accounts/${encodeURIComponent(id)}`,
        patchBody,
      );
      return formatAdminResponse(res);
    },

    'omni:accounts-delete': async (payload?: unknown) => {
      const id = extractId(payload);
      if (!id) return { ok: false, error: 'Account ID is required' };
      const res = await adminFetch<Record<string, unknown>>('DELETE', `/api/accounts/${encodeURIComponent(id)}`);
      return formatAdminResponse(res);
    },

    'omni:accounts-sync': async (payload?: unknown) => {
      const id = extractId(payload);
      if (!id) return { ok: false, error: 'Account ID is required' };
      const res = await adminFetch<Record<string, unknown>>(
        'POST',
        `/api/accounts/${encodeURIComponent(id)}/sync`,
        undefined,
        { timeoutMs: 30_000 },
      );
      const formatted = formatAdminResponse(res);
      if (formatted.ok) {
        const st = getSidecarState();
        try {
          await syncModels({
            configDir,
            dataDir: st.dataDir,
            gatewayPort: st.gatewayPort,
          });
        } catch {
          // Non-fatal
        }
      }
      return formatted;
    },

    'omni:accounts-clear-cooldown': async (payload?: unknown) => {
      const id = extractId(payload);
      if (!id) return { ok: false, error: 'Account ID is required' };
      const res = await adminFetch<Record<string, unknown>>(
        'POST',
        `/api/accounts/${encodeURIComponent(id)}/clear-cooldown`,
      );
      return formatAdminResponse(res);
    },

    'omni:accounts-verify-all': async () => {
      const res = await adminFetch<Record<string, unknown>>('POST', '/api/accounts/verify-all', undefined, {
        timeoutMs: 60_000,
      });
      return formatAdminResponse(res);
    },

    'omni:quota-get': async (payload?: unknown) => {
      const opts = asRecord(payload);
      const forceRefresh = opts.refresh !== false && opts.refresh !== 0 && opts.refresh !== '0';
      const routePath = forceRefresh ? '/v1/quota?refresh=1' : '/v1/quota';
      const state = getSidecarState();
      const endpoint = `http://127.0.0.1:${state.gatewayPort}/v1/quota`;
      const res = await gatewayFetch<Record<string, unknown>>('GET', routePath, undefined, {
        timeoutMs: forceRefresh ? 16_000 : 12_000,
      });
      if (!res.ok) {
        return {
          ok: false,
          endpoint,
          status: res.status,
          error: res.error || `Failed to fetch OmniSwarm quota (HTTP ${res.status || 0})`,
        };
      }
      const data = asRecord(res.data);
      return {
        ok: true,
        endpoint,
        synced_at: typeof data.synced_at === 'number' ? data.synced_at : 0,
        checked_at: typeof data.checked_at === 'number' ? data.checked_at : Math.floor(Date.now() / 1000),
        accounts: Array.isArray(data.accounts) ? data.accounts : [],
      };
    },

    'omni:providers-list': async () => {
      const res = await adminFetch<Record<string, unknown>>('GET', '/api/custom-providers');
      return formatAdminResponse(res);
    },

    'omni:providers-scan': async (payload?: unknown) => {
      const body = asRecord(payload);
      const res = await adminFetch<Record<string, unknown>>('POST', '/api/custom-providers/scan', body, {
        timeoutMs: 25_000,
      });
      return formatAdminResponse(res);
    },

    'omni:providers-upsert': async (payload?: unknown) => {
      const body = asRecord(payload);
      const res = await adminFetch<Record<string, unknown>>('POST', '/api/custom-providers', body);
      return formatAdminResponse(res);
    },

    'omni:providers-delete': async (payload?: unknown) => {
      const id = extractId(payload);
      if (!id) return { ok: false, error: 'Provider ID is required' };
      const res = await adminFetch<Record<string, unknown>>(
        'DELETE',
        `/api/custom-providers/${encodeURIComponent(id)}`,
      );
      return formatAdminResponse(res);
    },

    'omni:routing-get': async () => {
      const settings = readAddonSettings(fsImpl, settingsPath);
      const gwRes = await adminFetch<Record<string, unknown>>('GET', '/api/gateway/status').catch(
        (): OmniFetchResult<Record<string, unknown>> => ({
          ok: false,
          status: 0,
          data: {},
          error: 'Gateway status unavailable',
        }),
      );
      const gwData = gwRes.ok ? asRecord(gwRes.data) : {};
      const routingStrategy = typeof gwData.routing_strategy === 'string' ? gwData.routing_strategy : undefined;
      const pinnedAccountId =
        typeof gwData.pinned_account_id === 'string' || gwData.pinned_account_id === null
          ? gwData.pinned_account_id
          : undefined;

      return {
        ok: true,
        ...settings,
        settings,
        ...(routingStrategy ? { routing_strategy: routingStrategy, routingStrategy } : {}),
        ...(pinnedAccountId !== undefined ? { pinned_account_id: pinnedAccountId } : {}),
      };
    },

    'omni:routing-save': async (payload?: unknown) => {
      const incoming = asRecord(payload);
      const existing = readAddonSettings(fsImpl, settingsPath);
      const warnings: string[] = [];
      const mergedRaw = buildAddonSettingsPayload(existing, incoming);
      const normalized = parseAddonSettings(JSON.stringify(mergedRaw), (msg) => warnings.push(msg));
      atomicWriteJson(fsImpl, settingsPath, normalized);

      const routingStrategy =
        typeof incoming.routing_strategy === 'string'
          ? incoming.routing_strategy.trim()
          : typeof incoming.routingStrategy === 'string'
            ? incoming.routingStrategy.trim()
            : '';
      const hasPinned = 'pinned_account_id' in incoming;
      const pinnedAccountId =
        typeof incoming.pinned_account_id === 'string'
          ? incoming.pinned_account_id.trim() || null
          : incoming.pinned_account_id === null
            ? null
            : undefined;

      if (routingStrategy || hasPinned) {
        const gwBody: Record<string, unknown> = {};
        if (routingStrategy) gwBody.routing_strategy = routingStrategy;
        if (hasPinned) gwBody.pinned_account_id = pinnedAccountId;
        const gwRes = await adminFetch<Record<string, unknown>>('PUT', '/api/gateway/routing', gwBody);
        if (!gwRes.ok) {
          return {
            ok: false,
            settingsSaved: true,
            settings: normalized,
            ...(warnings.length ? { warnings } : {}),
            status: gwRes.status,
            error: gwRes.error || `Failed to update gateway routing (HTTP ${gwRes.status || 0})`,
          };
        }
      }

      return {
        ok: true,
        success: true,
        ...normalized,
        settings: normalized,
        ...(routingStrategy ? { routing_strategy: routingStrategy, routingStrategy } : {}),
        ...(hasPinned ? { pinned_account_id: pinnedAccountId } : {}),
        ...(warnings.length ? { warnings } : {}),
      };
    },

    'omni:security-status': async () => {
      const state = getSidecarState();
      const gatewayMasked = maskToken(readToken(state.dataDir, 'secret-token.txt'));
      const adminMasked = maskToken(readToken(state.dataDir, 'admin-token.txt'));
      const mcpMasked = gatewayMasked;
      const addonSettings = readAddonSettings(fsImpl, settingsPath);
      const loadSafeguard = getOmniLoadSnapshot(addonSettings.omniLoadSafeguard);

      const secRes = await adminFetch<Record<string, unknown>>('GET', '/api/security/status').catch(
        (): OmniFetchResult<Record<string, unknown>> => ({
          ok: false,
          status: 0,
          data: {},
          error: 'Security status unavailable',
        }),
      );
      const remote = secRes.ok ? { ...asRecord(secRes.data) } : {};
      // Defense-in-depth: never forward raw token fields over IPC.
      delete remote.token;
      delete remote.tokens;
      delete remote.secret;
      delete remote.admin_token;
      delete remote.mcp_token;
      delete remote.gateway_token;

      return {
        ok: true,
        ...remote,
        gatewayPort: state.gatewayPort,
        adminPort: state.adminPort,
        mcpPort: state.mcpPort,
        ports: {
          gateway: state.gatewayPort,
          admin: state.adminPort,
          mcp: state.mcpPort,
        },
        tokens: {
          gateway: gatewayMasked,
          admin: adminMasked,
          mcp: mcpMasked,
        },
        gatewayTokenMasked: gatewayMasked,
        adminTokenMasked: adminMasked,
        mcpTokenMasked: mcpMasked,
        loadSafeguard,
        offlineMode: Boolean(addonSettings.offlineMode),
        blockAutoUpdate: addonSettings.blockAutoUpdate !== false,
        ...(!secRes.ok && secRes.error ? { adminError: secRes.error } : {}),
      };
    },

    'omni:load-status': () => {
      const addonSettings = readAddonSettings(fsImpl, settingsPath);
      const snapshot = getOmniLoadSnapshot(addonSettings.omniLoadSafeguard ?? defaultOmniLoadSafeguard());
      return {
        ok: true,
        ...snapshot,
      };
    },

    'omni:load-reset': () => {
      resetOmniLoadStats();
      const addonSettings = readAddonSettings(fsImpl, settingsPath);
      const snapshot = getOmniLoadSnapshot(addonSettings.omniLoadSafeguard ?? defaultOmniLoadSafeguard());
      return {
        ok: true,
        success: true,
        ...snapshot,
      };
    },

    'omni:security-copy-token': (payload?: unknown) => {
      const rec = asRecord(payload);
      const kind = rec.kind;
      if (kind !== 'gateway' && kind !== 'admin' && kind !== 'mcp') {
        return { ok: false, error: "Token kind must be 'gateway', 'admin', or 'mcp'" };
      }
      const state = getSidecarState();
      const filename: OmniTokenFile = kind === 'admin' ? 'admin-token.txt' : 'secret-token.txt';
      const rawToken = readToken(state.dataDir, filename);
      if (!rawToken) {
        return { ok: false, error: `OmniSwarm ${kind} token is not available` };
      }
      writeClipboard(rawToken);
      return {
        ok: true,
        success: true,
        kind,
        masked: maskToken(rawToken),
      };
    },

    'omni:security-rotate-mcp-token': async (payload?: unknown) => {
      const body = asRecord(payload);
      const res = await adminFetch<Record<string, unknown>>('POST', '/api/security/mcp-token', body);
      if (!res.ok) {
        return formatAdminResponse(res);
      }
      const data = { ...asRecord(res.data) };
      const rawToken = typeof data.token === 'string' ? data.token : '';
      delete data.token;
      if (rawToken && body.copyToClipboard === true) {
        writeClipboard(rawToken);
      }
      return {
        ...data,
        ok: true,
        success: true,
        ...(rawToken ? { token_masked: maskToken(rawToken) } : {}),
      };
    },

    'omni:muse-bridge-status': async () => {
      const res = await adminFetch<Record<string, unknown>>('GET', '/api/muse-bridge/status');
      if (!res.ok) return formatAdminResponse(res);
      return { ...asRecord(res.data), ok: true, success: true };
    },

    'omni:muse-bridge-config': async (payload?: unknown) => {
      const body = asRecord(payload);
      const res = await adminFetch<Record<string, unknown>>('POST', '/api/muse-bridge/config', body, {
        timeoutMs: 35_000,
      });
      if (!res.ok) return formatAdminResponse(res);
      return { ...asRecord(res.data), ok: true, success: true };
    },

    'omni:muse-bridge-enable': async (payload?: unknown) => {
      const body = asRecord(payload);
      const res = await adminFetch<Record<string, unknown>>('POST', '/api/muse-bridge/enable', body, {
        timeoutMs: 35_000,
      });
      if (!res.ok) return formatAdminResponse(res);
      return { ...asRecord(res.data), ok: true, success: true };
    },

    'omni:muse-bridge-disable': async () => {
      const res = await adminFetch<Record<string, unknown>>('POST', '/api/muse-bridge/disable', {});
      if (!res.ok) return formatAdminResponse(res);
      return { ...asRecord(res.data), ok: true, success: true };
    },

    'omni:muse-bridge-auto-pair': async (opts?: unknown) => {
      const body = asRecord(opts);
      const res = await adminFetch<Record<string, unknown>>('POST', '/api/muse-bridge/auto-pair', body);
      if (!res.ok) return formatAdminResponse(res);
      return { ...asRecord(res.data), ok: true, success: true };
    },

    'omni:muse-bridge-copy-text': (payload?: unknown) => {
      const rec = asRecord(payload);
      const text = typeof rec.text === 'string' ? rec.text.trim() : '';
      if (!text) return { ok: false, success: false, error: 'Nothing to copy' };
      writeClipboard(text);
      return { ok: true, success: true };
    },
  };
}

export function registerOmniIpcHandlers(configDir: string): void {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { clipboard, ipcMain } = require('electron');
  const actions = createOmniActions({
    configDir,
    writeClipboard: (text: string) => clipboard.writeText(text),
  });

  for (const [channel, action] of Object.entries(actions)) {
    ipcMain.handle(channel, async (_event: unknown, ...args: unknown[]) => {
      try {
        return await action(...args);
      } catch (error) {
        const status = (error as { status?: number }).status;
        return {
          ok: false,
          success: false,
          error: error instanceof Error ? error.message : String(error),
          ...(status ? { status } : {}),
        };
      }
    });
  }
}
