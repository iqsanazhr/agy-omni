/**
 * Idempotent bootstrap that syncs OmniSwarm loopback models into custom_models.json
 * using ModelStore + cryptoStore without touching non-OmniSwarm user models or
 * logging plaintext tokens.
 */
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

export interface SyncOmniSwarmModelsOptions {
  configDir?: string;
  dataDir?: string;
  gatewayPort?: number;
  secretToken?: string;
  /** Optional SecretCodec override for unit testing. */
  codec?: SecretCodec;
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

  const store = new ModelStore(modelsPath, codec);
  const existingModels = store.read();
  const existingByName = new Map(existingModels.map((model) => [model.name, model]));

  const toUpsert: ModelEntry[] = [];
  let synced = 0;
  let updated = 0;

  for (const template of OMNISWARM_MODEL_TEMPLATES) {
    const existing = existingByName.get(template.name);
    const desiredEffortGroup = (existing?.effortGroup as EffortGroupSpec | undefined) ?? template.effortGroup;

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
        supportsThinking: true,
        supportsVision: true,
        contextWindow: 1_000_000,
        maxOutputTokens: 65_536,
        timeout: 120000,
        maxRetries: 2,
        ...(template.fallbackModels ? { fallbackModels: [...template.fallbackModels] } : {}),
        compactionReasoningEffort: template.compactionReasoningEffort,
      });
      synced += 1;
      continue;
    }

    const currentPlainKey = tryDecodeKey(existing, codec);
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
        supportsThinking: existing.supportsThinking ?? true,
        supportsVision: existing.supportsVision ?? true,
        contextWindow: (existing.contextWindow as number | undefined) ?? 1_000_000,
        maxOutputTokens: (existing.maxOutputTokens as number | undefined) ?? 65_536,
        timeout: (existing.timeout as number | undefined) ?? 120000,
        maxRetries: (existing.maxRetries as number | undefined) ?? 2,
        compactionReasoningEffort: (existing.compactionReasoningEffort as string | undefined) ?? template.compactionReasoningEffort,
      };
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
