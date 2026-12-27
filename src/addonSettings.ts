/**
 * Addon-wide settings that do not belong to a single custom model.
 *
 * The file is optional and lives beside `custom_models.json`. Every setting is
 * off when it is missing, so an absent or empty file changes nothing.
 */
export const ADDON_SETTINGS_FILE = 'addon_settings.json';

export const SUBAGENT_TIERS = ['inherit', 'flash_lite', 'flash', 'pro'] as const;
export type SubagentTier = (typeof SUBAGENT_TIERS)[number];

export const OMNI_LOAD_PROFILES = ['conservative', 'normal', 'custom'] as const;
export type OmniLoadProfile = (typeof OMNI_LOAD_PROFILES)[number];

export interface OmniLoadSafeguardSettings {
  /** Enable client-side pacing, concurrency limiting, and overload alerts for OmniSwarm requests. */
  enabled: boolean;
  /** Preset name for quick selection in Settings UI. */
  profile: OmniLoadProfile;
  /** Maximum simultaneous in-flight requests to the OmniSwarm loopback gateway (1..2 locked, 1..8 unlocked). */
  maxConcurrent: number;
  /** Minimum delay between consecutive OmniSwarm dispatches in milliseconds (1000..60000 locked, 0..60000 unlocked). */
  minIntervalMs: number;
  /** Rolling 1-minute request threshold before triggering a high-load alert (1..15 locked, 1..120 unlocked). */
  alertPerMinute: number;
  /** Rolling 1-hour request threshold before triggering a high-load alert (5..120 locked, 5..1000 unlocked). */
  alertPerHour: number;
  /** If true, reject new OmniSwarm requests with a safeguard pause when alert thresholds are exceeded. */
  blockOnAlert: boolean;
  /** Must be explicitly confirmed/unlocked before disabling safeguard or setting custom high-load bounds. */
  unlocked?: boolean;
}

export const OMNI_LOAD_PRESETS: Record<
  Exclude<OmniLoadProfile, 'custom'>,
  Omit<OmniLoadSafeguardSettings, 'enabled' | 'profile' | 'unlocked'>
> = {
  conservative: {
    maxConcurrent: 1,
    minIntervalMs: 4000,
    alertPerMinute: 5,
    alertPerHour: 35,
    blockOnAlert: false,
  },
  normal: {
    maxConcurrent: 2,
    minIntervalMs: 1500,
    alertPerMinute: 10,
    alertPerHour: 80,
    blockOnAlert: false,
  },
};

export function defaultOmniLoadSafeguard(): OmniLoadSafeguardSettings {
  return {
    enabled: true,
    profile: 'normal',
    unlocked: true,
    ...OMNI_LOAD_PRESETS.normal,
  };
}

export interface AddonSettings {
  /** Native model IDs removed from the picker groups (`agentModelSorts`). */
  hiddenNativeModels: string[];
  /** Saved custom model names for native subagent tiers, used only under built-in parents. */
  subagentTierMap: Partial<Record<SubagentTier, string>>;
  /**
   * Targets for subagent types (the `TypeName` of `invoke_subagent`, such as `browser`), keyed in
   * lower case. A value is `inherit` (the parent's custom model) or a saved name or `@` alias.
   */
  subagentTypeMap: Record<string, string>;
  /** `@name` aliases for saved custom model names, accepted by subagents and delegation. */
  modelAliases: Record<string, string>;
  /** Saved name or `@` alias that takes native generation requests after a Google quota error. */
  nativeOverflowModel?: string;
  /** Send `x-omni-use-cursor: 1` when forwarding to the OmniSwarm loopback gateway. */
  omniHybridCursor?: boolean;
  /** Client-side load pacing, concurrency cap, and normal-usage alert thresholds for OmniSwarm. */
  omniLoadSafeguard?: OmniLoadSafeguardSettings;
  /** Block all non-loopback outbound requests (Google Cloud Code & cloud APIs) for local-only models. */
  offlineMode?: boolean;
  /** Prevent vendor electron-updater from silently overwriting the patched app.asar (default true). */
  blockAutoUpdate?: boolean;
}

/** True when a hostname points strictly to the local loopback interface. */
export function isLoopbackHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  return normalized === '127.0.0.1' || normalized === 'localhost' || normalized === '::1';
}

/** True when a configured API URL targets a local loopback server (e.g. Ollama, LM Studio, llama.cpp). */
export function isLoopbackApiUrl(rawUrl?: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return ['http:', 'https:'].includes(parsed.protocol) && isLoopbackHostname(parsed.hostname);
  } catch {
    return false;
  }
}

/** `@` followed by a letter or digit, then letters, digits, `.`, `_` or `-`. */
export const MODEL_ALIAS = /^@[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

interface SettingsReader {
  existsSync(path: string): boolean;
  readFileSync(path: string, encoding: 'utf8'): string;
}

/** A subagent type name such as `browser`, or `*` as a wildcard default for all subagent types. */
const SUBAGENT_TYPE = /^(\*|[A-Za-z0-9][A-Za-z0-9._-]{0,63})$/;

const KNOWN_KEYS = new Set([
  'hiddenNativeModels',
  'subagentTierMap',
  'subagentTypeMap',
  'modelAliases',
  'nativeOverflowModel',
  'omniHybridCursor',
  'omniLoadSafeguard',
  'offlineMode',
  'blockAutoUpdate',
]);

export function defaultAddonSettings(): AddonSettings {
  return { hiddenNativeModels: [], subagentTierMap: {}, subagentTypeMap: {}, modelAliases: {} };
}

function modelIds(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') return undefined;
    const id = item.trim().replace(/^models\//, '');
    if (!id || id.length > 256) return undefined;
    ids.push(id);
  }
  return [...new Set(ids)];
}

/** Parse the settings text. Invalid entries are reported and ignored, never guessed. */
export function parseAddonSettings(text: string, warn: (message: string) => void = () => {}): AddonSettings {
  const settings = defaultAddonSettings();
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    warn(`${ADDON_SETTINGS_FILE} is not valid JSON; using the defaults`);
    return settings;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    warn(`${ADDON_SETTINGS_FILE} must contain a JSON object; using the defaults`);
    return settings;
  }
  const record = raw as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!KNOWN_KEYS.has(key)) warn(`Ignoring unknown setting "${key}" in ${ADDON_SETTINGS_FILE}`);
  }
  if (record.hiddenNativeModels !== undefined) {
    const ids = modelIds(record.hiddenNativeModels);
    if (ids) settings.hiddenNativeModels = ids;
    else warn(`hiddenNativeModels in ${ADDON_SETTINGS_FILE} must be an array of model IDs; ignoring it`);
  }
  if (record.subagentTierMap !== undefined) {
    const value = record.subagentTierMap;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [tier, target] of Object.entries(value as Record<string, unknown>)) {
        if (!(SUBAGENT_TIERS as readonly string[]).includes(tier)) {
          warn(`Ignoring unknown tier "${tier}" in subagentTierMap; use ${SUBAGENT_TIERS.join(', ')}`);
        } else if (typeof target === 'string' && target.trim() && target.length <= 256) {
          settings.subagentTierMap[tier as SubagentTier] = target.trim();
        } else {
          warn(`subagentTierMap.${tier} must be the saved name of a custom model; ignoring it`);
        }
      }
    } else warn(`subagentTierMap in ${ADDON_SETTINGS_FILE} must be an object; ignoring it`);
  }
  if (record.subagentTypeMap !== undefined) {
    const value = record.subagentTypeMap;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [type, target] of Object.entries(value as Record<string, unknown>)) {
        if (!SUBAGENT_TYPE.test(type)) {
          warn(`Ignoring subagent type "${type}" in subagentTypeMap; use letters, digits, ".", "_" or "-"`);
        } else if (typeof target === 'string' && target.trim() && target.length <= 256) {
          const trimmed = target.trim();
          settings.subagentTypeMap[type.toLowerCase()] = trimmed.toLowerCase() === 'inherit' ? 'inherit' : trimmed;
        } else {
          warn(`subagentTypeMap.${type} must be "inherit" or the saved name or @alias of a custom model; ignoring it`);
        }
      }
    } else warn(`subagentTypeMap in ${ADDON_SETTINGS_FILE} must be an object; ignoring it`);
  }
  if (record.modelAliases !== undefined) {
    const value = record.modelAliases;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [alias, target] of Object.entries(value as Record<string, unknown>)) {
        if (!MODEL_ALIAS.test(alias)) {
          warn(`Ignoring alias "${alias}" in modelAliases; start it with @ and use letters, digits, ".", "_" or "-"`);
        } else if (
          typeof target === 'string' &&
          target.trim() &&
          !target.trim().startsWith('@') &&
          target.length <= 256
        ) {
          settings.modelAliases[alias] = target.trim();
        } else {
          warn(`modelAliases.${alias} must be the saved name of a custom model; ignoring it`);
        }
      }
    } else warn(`modelAliases in ${ADDON_SETTINGS_FILE} must be an object; ignoring it`);
  }
  if (record.nativeOverflowModel !== undefined) {
    const value = record.nativeOverflowModel;
    if (typeof value === 'string' && value.trim() && value.length <= 256) settings.nativeOverflowModel = value.trim();
    else warn(`nativeOverflowModel must be the saved name or @alias of a custom model; ignoring it`);
  }
  if (record.omniHybridCursor !== undefined) {
    if (typeof record.omniHybridCursor === 'boolean') settings.omniHybridCursor = record.omniHybridCursor;
    else warn(`omniHybridCursor in ${ADDON_SETTINGS_FILE} must be a boolean; ignoring it`);
  }
  if (record.offlineMode !== undefined) {
    if (typeof record.offlineMode === 'boolean') settings.offlineMode = record.offlineMode;
    else warn(`offlineMode in ${ADDON_SETTINGS_FILE} must be a boolean; ignoring it`);
  }
  if (record.blockAutoUpdate !== undefined) {
    if (typeof record.blockAutoUpdate === 'boolean') settings.blockAutoUpdate = record.blockAutoUpdate;
    else warn(`blockAutoUpdate in ${ADDON_SETTINGS_FILE} must be a boolean; ignoring it`);
  }
  if (record.omniLoadSafeguard !== undefined) {
    const rawGuard = record.omniLoadSafeguard;
    if (rawGuard && typeof rawGuard === 'object' && !Array.isArray(rawGuard)) {
      const g = rawGuard as Record<string, unknown>;
      const base = defaultOmniLoadSafeguard();
      const unlocked = g.unlocked !== false;
      const requestedProfile: OmniLoadProfile =
        typeof g.profile === 'string' && (OMNI_LOAD_PROFILES as readonly string[]).includes(g.profile)
          ? (g.profile as OmniLoadProfile)
          : base.profile;
      const profile: OmniLoadProfile = !unlocked && requestedProfile === 'custom' ? 'normal' : requestedProfile;
      const presetValues = profile === 'custom' ? OMNI_LOAD_PRESETS.normal : OMNI_LOAD_PRESETS[profile];
      const clampInt = (val: unknown, min: number, max: number, fallback: number, name: string): number => {
        if (val === undefined) return fallback;
        if (typeof val !== 'number' || !Number.isFinite(val)) {
          warn(`omniLoadSafeguard.${name} in ${ADDON_SETTINGS_FILE} must be a finite number; using ${fallback}`);
          return fallback;
        }
        return Math.max(min, Math.min(max, Math.round(val)));
      };
      settings.omniLoadSafeguard = {
        enabled: unlocked ? (typeof g.enabled === 'boolean' ? g.enabled : base.enabled) : true,
        profile,
        unlocked,
        maxConcurrent: unlocked
          ? clampInt(g.maxConcurrent, 1, 8, presetValues.maxConcurrent, 'maxConcurrent')
          : clampInt(g.maxConcurrent, 1, 2, presetValues.maxConcurrent, 'maxConcurrent'),
        minIntervalMs: unlocked
          ? clampInt(g.minIntervalMs, 0, 60_000, presetValues.minIntervalMs, 'minIntervalMs')
          : clampInt(g.minIntervalMs, 1000, 60_000, presetValues.minIntervalMs, 'minIntervalMs'),
        alertPerMinute: unlocked
          ? clampInt(g.alertPerMinute, 1, 120, presetValues.alertPerMinute, 'alertPerMinute')
          : clampInt(g.alertPerMinute, 1, 15, presetValues.alertPerMinute, 'alertPerMinute'),
        alertPerHour: unlocked
          ? clampInt(g.alertPerHour, 5, 1000, presetValues.alertPerHour, 'alertPerHour')
          : clampInt(g.alertPerHour, 5, 120, presetValues.alertPerHour, 'alertPerHour'),
        blockOnAlert: typeof g.blockOnAlert === 'boolean' ? g.blockOnAlert : presetValues.blockOnAlert,
      };
    } else {
      warn(`omniLoadSafeguard in ${ADDON_SETTINGS_FILE} must be an object; ignoring it`);
    }
  }
  return settings;
}

/** Read the settings file; a missing or unreadable file yields the defaults. */
const lastRead = new Map<string, { text: string; settings: AddonSettings }>();

export function readAddonSettings(
  fs: SettingsReader,
  filename: string,
  warn: (message: string) => void = () => {},
): AddonSettings {
  try {
    if (!fs.existsSync(filename)) return defaultAddonSettings();
    const text = String(fs.readFileSync(filename, 'utf8'));
    // The proxy reads the file per request; parse and warn again only after it changed.
    const cached = lastRead.get(filename);
    if (cached?.text === text) return cached.settings;
    const settings = parseAddonSettings(text, warn);
    lastRead.set(filename, { text, settings });
    return settings;
  } catch (error) {
    warn(`Could not read ${ADDON_SETTINGS_FILE}: ${error instanceof Error ? error.message : String(error)}`);
    return defaultAddonSettings();
  }
}
