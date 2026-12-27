/**
 * Idempotent bootstrap that syncs OmniSwarm loopback models into custom_models.json
 * using ModelStore + cryptoStore without touching non-OmniSwarm user models or
 * logging plaintext tokens.
 */
import * as http from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import log from 'electron-log';
import { ModelStore, decodeSecret, type ModelEntry, type SecretCodec } from './modelStore';
import * as cryptoStore from './cryptoStore';
import {
  DEFAULT_OMNI_GATEWAY_PORT,
  getOmniSidecarState,
  maskOmniToken,
  readOmniToken,
  resolveOmniDataDir,
} from './omniSidecar';

export interface DiscoveredOmniModel {
  id: string;
  provider?: string;
  owned_by?: string;
  display_name?: string;
  description?: string;
  supports_thinking_level?: boolean;
  locked?: boolean;
  upsell?: boolean;
  required_tier?: string | null;
}

export interface SyncOmniSwarmModelsOptions {
  configDir?: string;
  dataDir?: string;
  gatewayPort?: number;
  secretToken?: string;
  /** Optional SecretCodec override for unit testing. */
  codec?: SecretCodec;
  /** Optional pre-fetched /v1/models list (skips loopback fetch when supplied, useful for tests). */
  discoveredModels?: DiscoveredOmniModel[];
}

export interface SyncOmniSwarmModelsResult {
  synced: number;
  updated: number;
  skipped: boolean;
  reason?: string;
}

interface EffortGroupSpec {
  id: string;
  displayName: string;
  suffix: 'low' | 'medium' | 'high' | 'xhigh';
  label: string;
}

interface OmniModelTemplate {
  name: string;
  displayName: string;
  description: string;
  externalModelName: string;
  reasoningEffort?: 'low' | 'medium' | 'high';
  effortGroup?: EffortGroupSpec;
  fallbackModels?: string[];
  compactionReasoningEffort: 'low';
  supportsThinking?: boolean;
  supportsVision?: boolean;
  contextWindow?: number;
  maxOutputTokens?: number;
  locked?: boolean;
  lockedReason?: string;
}

export const OMNISWARM_MODEL_TEMPLATES: readonly OmniModelTemplate[] = [
  {
    name: 'models/omniswarm-gemini-helium-low',
    displayName: 'OmniSwarm Helium (Low)',
    description: 'Gemini Helium via OmniSwarm (Low thinking)',
    externalModelName: 'gemini-helium',
    reasoningEffort: 'low',
    effortGroup: { id: 'omni-gemini-helium', displayName: 'OmniSwarm Helium', suffix: 'low', label: 'Low' },
    fallbackModels: ['models/omniswarm-gemini-auto'],
    compactionReasoningEffort: 'low',
  },
  {
    name: 'models/omniswarm-gemini-helium-medium',
    displayName: 'OmniSwarm Helium (Medium)',
    description: 'Gemini Helium via OmniSwarm (Medium thinking)',
    externalModelName: 'gemini-helium',
    reasoningEffort: 'medium',
    effortGroup: { id: 'omni-gemini-helium', displayName: 'OmniSwarm Helium', suffix: 'medium', label: 'Medium' },
    fallbackModels: ['models/omniswarm-gemini-auto'],
    compactionReasoningEffort: 'low',
  },
  {
    name: 'models/omniswarm-gemini-helium-high',
    displayName: 'OmniSwarm Helium (High)',
    description: 'Gemini Helium via OmniSwarm (High thinking)',
    externalModelName: 'gemini-helium',
    reasoningEffort: 'high',
    effortGroup: { id: 'omni-gemini-helium', displayName: 'OmniSwarm Helium', suffix: 'high', label: 'High' },
    fallbackModels: ['models/omniswarm-gemini-auto'],
    compactionReasoningEffort: 'low',
  },
  {
    name: 'models/omniswarm-gemini-4-neon-low',
    displayName: 'OmniSwarm Neon (Low)',
    description: 'Gemini 4 Neon via OmniSwarm (Low thinking)',
    externalModelName: 'gemini-4-neon',
    reasoningEffort: 'low',
    effortGroup: { id: 'omni-gemini-4-neon', displayName: 'OmniSwarm Neon', suffix: 'low', label: 'Low' },
    fallbackModels: ['models/omniswarm-gemini-auto'],
    compactionReasoningEffort: 'low',
  },
  {
    name: 'models/omniswarm-gemini-4-neon-medium',
    displayName: 'OmniSwarm Neon (Medium)',
    description: 'Gemini 4 Neon via OmniSwarm (Medium thinking)',
    externalModelName: 'gemini-4-neon',
    reasoningEffort: 'medium',
    effortGroup: { id: 'omni-gemini-4-neon', displayName: 'OmniSwarm Neon', suffix: 'medium', label: 'Medium' },
    fallbackModels: ['models/omniswarm-gemini-auto'],
    compactionReasoningEffort: 'low',
  },
  {
    name: 'models/omniswarm-gemini-4-neon-high',
    displayName: 'OmniSwarm Neon (High)',
    description: 'Gemini 4 Neon via OmniSwarm (High thinking)',
    externalModelName: 'gemini-4-neon',
    reasoningEffort: 'high',
    effortGroup: { id: 'omni-gemini-4-neon', displayName: 'OmniSwarm Neon', suffix: 'high', label: 'High' },
    fallbackModels: ['models/omniswarm-gemini-auto'],
    compactionReasoningEffort: 'low',
  },
  {
    name: 'models/omniswarm-gemini-auto',
    displayName: 'OmniSwarm Auto',
    description: 'Gemini Auto smart routing via OmniSwarm',
    externalModelName: 'gemini-auto',
    compactionReasoningEffort: 'low',
  },
  {
    name: 'models/omniswarm-helium-task',
    displayName: 'OmniSwarm Helium Task',
    description: 'Gemini Helium Task mode via OmniSwarm',
    externalModelName: 'helium-task',
    compactionReasoningEffort: 'low',
  },
  {
    name: 'models/omniswarm-neon-task',
    displayName: 'OmniSwarm Neon Task',
    description: 'Gemini 4 Neon Task mode via OmniSwarm',
    externalModelName: 'neon-task',
    compactionReasoningEffort: 'low',
  },
];

function defaultConfigDir(): string {
  let home = os.homedir();
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const electron = require('electron');
    if (electron?.app?.getPath) home = electron.app.getPath('home');
  } catch {
    // Running outside Electron (tests or standalone node)
  }
  return path.join(home, '.gemini', 'antigravity');
}

function sameEffortGroup(a: unknown, b: EffortGroupSpec | undefined): boolean {
  if (!b) return a === undefined;
  if (!a || typeof a !== 'object') return false;
  const rec = a as Record<string, unknown>;
  return rec.id === b.id && rec.displayName === b.displayName && rec.suffix === b.suffix && rec.label === b.label;
}

function tryDecodeKey(entry: ModelEntry, codec: SecretCodec): string | null {
  try {
    return decodeSecret(entry.apiKey, codec);
  } catch {
    return null;
  }
}

function detectDynamicProvider(m: DiscoveredOmniModel): 'openai' | 'muse' | 'claude' | null {
  const prov = String(m.provider || '').trim().toLowerCase();
  const owned = String(m.owned_by || '').trim().toLowerCase();
  const low = String(m.id || '').trim().toLowerCase();
  if (!low) return null;
  if (prov === 'muse' || owned === 'meta-muse' || low.startsWith('muse-') || low === 'muse') return 'muse';
  if (prov === 'claude' || owned === 'anthropic' || low.startsWith('claude-') || low === 'claude') return 'claude';
  if (
    prov === 'openai' ||
    owned === 'openai' ||
    low.startsWith('gpt-') ||
    low.startsWith('chatgpt-') ||
    low.startsWith('o3') ||
    low.startsWith('o4')
  ) {
    return 'openai';
  }
  return null;
}

function formatDynamicModelDisplayName(
  provider: 'openai' | 'muse' | 'claude',
  id: string,
  rawDisplay?: string,
): string {
  const known: Record<string, string> = {
    'gpt-6': 'ChatGPT GPT-6',
    'gpt-6-mini': 'ChatGPT GPT-6 Mini',
    'gpt-6-t-mini': 'ChatGPT GPT-6 Thinking Mini',
    'gpt-5-6-mini': 'ChatGPT GPT-5.6 Mini',
    'gpt-5-6-t-mini': 'ChatGPT GPT-5.6 Thinking Mini',
    'gpt-5.6-terra-wm': 'ChatGPT GPT-5.6 Terra',
    'gpt-5.6-luna-wm': 'ChatGPT GPT-5.6 Luna',
    'muse-1.3-spark': 'Muse 1.3 Spark',
    'claude-sonnet-5-6': 'Claude Sonnet 5.6',
    'claude-haiku-5-5': 'Claude Haiku 5.5',
    'claude-sonnet-5-5': 'Claude Sonnet 5.5',
    'claude-sonnet-5': 'Claude Sonnet 5',
    'claude-opus-5-6': 'Claude Opus 5.6',
    'claude-opus-5-5': 'Claude Opus 5.5',
    'claude-opus-5': 'Claude Opus 5',
    'claude-opus-4-8': 'Claude Opus 4.8',
    'claude-opus-4-7': 'Claude Opus 4.7',
    'claude-opus-4-6': 'Claude Opus 4.6',
    'claude-opus-3': 'Claude Opus 3',
    'claude-fable-5-2': 'Claude Fable 5.2',
    'claude-fable-5-1': 'Claude Fable 5.1',
    'claude-fable-5': 'Claude Fable 5',
  };
  const key = id.toLowerCase();
  if (known[key]) return known[key];
  const cleanRaw = String(rawDisplay || '').trim();
  if (cleanRaw) return cleanRaw.replace(/\s*\([^)]*\)\s*$/, '').trim() || cleanRaw;
  if (provider === 'claude') return `Claude ${id}`;
  return provider === 'muse' ? `Muse ${id}` : `ChatGPT ${id}`;
}

function buildDynamicProviderTemplates(discovered: DiscoveredOmniModel[]): OmniModelTemplate[] {
  const skipped = new Set(['auto', 'research']);
  const filtered = discovered.filter((m) => {
    const id = String(m.id || '').trim();
    const low = id.toLowerCase();
    if (!id || skipped.has(low) || low.startsWith('chatgpt_alpha_') || low.endsWith('-mini-mini')) return false;
    return detectDynamicProvider(m) !== null;
  });
  const hasGpt6Mini = filtered.some((m) => m.id.toLowerCase() === 'gpt-6-mini');
  const seen = new Set<string>();
  const out: OmniModelTemplate[] = [];
  for (const m of filtered) {
    const prov = detectDynamicProvider(m);
    if (!prov) continue;
    const id = m.id.trim();
    const safeSlug = id.toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
    const name = `models/omniswarm-${prov}-${safeSlug}`;
    if (seen.has(name)) continue;
    seen.add(name);
    const isThinking = Boolean(m.supports_thinking_level) || /-t-|-wm$/i.test(id);
    const isLocked = Boolean(m.locked);
    const lockedReason = isLocked
      ? String(m.required_tier || (prov === 'openai' ? 'Plus' : 'Pro')).trim()
      : undefined;
    out.push({
      name,
      displayName: formatDynamicModelDisplayName(prov, id, m.display_name),
      description:
        m.description?.trim() ||
        (prov === 'muse'
          ? `Meta Muse.ai (${id}) via OmniSwarm`
          : prov === 'claude'
            ? `Anthropic Claude (${id}) via OmniSwarm`
            : `OpenAI ChatGPT (${id}) via OmniSwarm`),
      externalModelName: id,
      ...(!isLocked && prov === 'openai' && hasGpt6Mini && id.toLowerCase() !== 'gpt-6-mini'
        ? { fallbackModels: ['models/omniswarm-openai-gpt-6-mini'] }
        : {}),
      compactionReasoningEffort: 'low',
      supportsThinking: isThinking,
      supportsVision: false,
      contextWindow: prov === 'claude' ? 200_000 : prov === 'muse' ? 128_000 : isThinking ? 256_000 : 32_768,
      maxOutputTokens: 16_384,
      ...(isLocked ? { locked: true, lockedReason } : { locked: false }),
    });
  }
  return out;
}

function fetchLoopbackModels(gatewayPort: number, secretToken: string): Promise<DiscoveredOmniModel[]> {
  return new Promise((resolve) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: gatewayPort,
        path: '/v1/models',
        method: 'GET',
        headers: {
          Authorization: `Bearer ${secretToken}`,
          Accept: 'application/json',
        },
        timeout: 2500,
      },
      (res) => {
        if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          resolve([]);
          return;
        }
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { data?: DiscoveredOmniModel[] };
            resolve(Array.isArray(parsed?.data) ? parsed.data : []);
          } catch {
            resolve([]);
          }
        });
      },
    );
    req.on('timeout', () => {
      req.destroy();
      resolve([]);
    });
    req.on('error', () => resolve([]));
    req.end();
  });
}

export async function syncOmniSwarmModels(
  options: SyncOmniSwarmModelsOptions = {},
): Promise<SyncOmniSwarmModelsResult> {
  const sidecarState = getOmniSidecarState();
  const dataDir = options.dataDir || sidecarState.dataDir || resolveOmniDataDir();
  const secretToken = (options.secretToken ?? readOmniToken(dataDir, 'secret-token.txt')).trim();

  if (!secretToken) {
    return { synced: 0, updated: 0, skipped: true, reason: 'secret-token.txt not found or empty' };
  }

  const gatewayPort = options.gatewayPort || sidecarState.gatewayPort || DEFAULT_OMNI_GATEWAY_PORT;
  const apiUrl = `http://127.0.0.1:${gatewayPort}/v1`;
  const configDir = options.configDir ? path.resolve(options.configDir) : defaultConfigDir();
  const modelsPath = path.join(configDir, 'custom_models.json');

  if (!options.codec && options.configDir) {
    cryptoStore.configureCredentialDirectory(configDir);
  }
  const codec: SecretCodec = options.codec || {
    encryptString: cryptoStore.encryptString,
    decryptString: cryptoStore.decryptString,
  };

  const discovered = options.discoveredModels ?? (await fetchLoopbackModels(gatewayPort, secretToken));
  const dynamicTemplates = buildDynamicProviderTemplates(discovered);
  const allTemplates: OmniModelTemplate[] = [...OMNISWARM_MODEL_TEMPLATES, ...dynamicTemplates];

  const store = new ModelStore(modelsPath, codec);
  const existingModels = store.read();
  const existingByName = new Map(existingModels.map((model) => [model.name, model]));

  const toUpsert: ModelEntry[] = [];
  let synced = 0;
  let updated = 0;

  for (const template of allTemplates) {
    const existing = existingByName.get(template.name);
    const desiredEffortGroup = (existing?.effortGroup as EffortGroupSpec | undefined) ?? template.effortGroup;
    const defaultThinking = template.supportsThinking ?? true;
    const defaultVision = template.supportsVision ?? true;
    const defaultCtx = template.contextWindow ?? 1_000_000;
    const defaultMaxOut = template.maxOutputTokens ?? 65_536;

    if (!existing) {
      toUpsert.push({
        name: template.name,
        displayName: template.displayName,
        description: template.description,
        provider: 'custom',
        apiFormat: 'openai',
        apiUrl,
        apiKey: secretToken,
        externalModelName: template.externalModelName,
        ...(template.reasoningEffort ? { reasoningEffort: template.reasoningEffort } : {}),
        ...(template.effortGroup ? { effortGroup: { ...template.effortGroup } } : {}),
        enabled: true,
        supportsThinking: defaultThinking,
        supportsVision: defaultVision,
        contextWindow: defaultCtx,
        maxOutputTokens: defaultMaxOut,
        timeout: 120000,
        maxRetries: 2,
        ...(template.fallbackModels ? { fallbackModels: [...template.fallbackModels] } : {}),
        ...(template.locked ? { locked: true, lockedReason: template.lockedReason || 'Plus' } : {}),
        compactionReasoningEffort: template.compactionReasoningEffort,
      });
      synced += 1;
      continue;
    }

    const currentPlainKey = tryDecodeKey(existing, codec);
    const existingLocked = Boolean(existing.locked);
    const desiredLocked = Boolean(template.locked);
    const existingReason = typeof existing.lockedReason === 'string' ? existing.lockedReason : undefined;
    const desiredReason = desiredLocked ? template.lockedReason || 'Plus' : undefined;
    const needsUpdate =
      existing.apiUrl !== apiUrl ||
      existing.provider !== 'custom' ||
      existing.apiFormat !== 'openai' ||
      existing.externalModelName !== template.externalModelName ||
      currentPlainKey !== secretToken ||
      !existing.encrypted ||
      existing.supportsThinking === undefined ||
      existing.supportsVision === undefined ||
      existing.contextWindow === undefined ||
      existing.maxOutputTokens === undefined ||
      existingLocked !== desiredLocked ||
      existingReason !== desiredReason ||
      (template.effortGroup !== undefined && !sameEffortGroup(existing.effortGroup, desiredEffortGroup));

    if (needsUpdate) {
      const merged: ModelEntry = {
        ...existing,
        name: template.name,
        displayName: existing.displayName || template.displayName,
        description: existing.description || template.description,
        provider: 'custom',
        apiFormat: 'openai',
        apiUrl,
        apiKey: secretToken,
        externalModelName: template.externalModelName,
        ...(template.reasoningEffort && !existing.reasoningEffort ? { reasoningEffort: template.reasoningEffort } : {}),
        ...(desiredEffortGroup ? { effortGroup: { ...desiredEffortGroup } } : {}),
        enabled: existing.enabled ?? true,
        supportsThinking: existing.supportsThinking ?? defaultThinking,
        supportsVision: existing.supportsVision ?? defaultVision,
        contextWindow: (existing.contextWindow as number | undefined) ?? defaultCtx,
        maxOutputTokens: (existing.maxOutputTokens as number | undefined) ?? defaultMaxOut,
        timeout: (existing.timeout as number | undefined) ?? 120000,
        maxRetries: (existing.maxRetries as number | undefined) ?? 2,
        compactionReasoningEffort: (existing.compactionReasoningEffort as string | undefined) ?? template.compactionReasoningEffort,
      };
      if (desiredLocked) {
        merged.locked = true;
        merged.lockedReason = desiredReason;
        delete merged.fallbackModels;
      } else {
        delete merged.locked;
        delete merged.lockedReason;
      }
      // Ensure ModelStore.prepare() re-encrypts the fresh plaintext secretToken.
      delete merged.encrypted;
      toUpsert.push(merged);
      updated += 1;
    }
  }

  if (toUpsert.length > 0) {
    store.import(toUpsert);
    log.info(
      `[OmniBootstrap] Synced OmniSwarm models (added=${synced}, updated=${updated}, gateway=${apiUrl}, token=${maskOmniToken(secretToken)})`,
    );
  }

  return { synced, updated, skipped: false };
}
