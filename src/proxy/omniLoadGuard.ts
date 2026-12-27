/**
 * Client-side load safeguard & normal-usage alert monitor for OmniSwarm loopback requests.
 *
 * Enforces optional concurrency limits and request pacing, tracks rolling 1-minute and 1-hour
 * request counts, and produces live alert telemetry when usage exceeds normal personal thresholds.
 */
import { defaultOmniLoadSafeguard, type OmniLoadSafeguardSettings } from '../addonSettings';

export type OmniLoadAlertLevel = 'ok' | 'warn' | 'critical';

export interface OmniLoadSnapshot {
  level: OmniLoadAlertLevel;
  alerts: string[];
  inFlight: number;
  queued: number;
  lastMinuteCount: number;
  lastHourCount: number;
  throttledCount: number;
  blockedCount: number;
  lastRequestAt: number | null;
  minuteUtilizationPct: number;
  hourUtilizationPct: number;
  settings: OmniLoadSafeguardSettings;
}

export class OmniLoadSafeguardError extends Error {
  readonly status = 429;
  readonly retryAfterMs: number;
  readonly snapshot: OmniLoadSnapshot;

  constructor(message: string, retryAfterMs: number, snapshot: OmniLoadSnapshot) {
    super(message);
    this.name = 'OmniLoadSafeguardError';
    this.retryAfterMs = retryAfterMs;
    this.snapshot = snapshot;
  }
}

export type OmniLoadPriority = 'interactive' | 'background';

export interface OmniLoadAcquireOptions {
  /** Skip minIntervalMs sleep and burst counter increment for retry/fallback attempts. */
  isRetry?: boolean;
  /** Interactive user turns queue ahead of background/overflow turns when slots are saturated. */
  priority?: OmniLoadPriority;
}

interface Waiter {
  priority: OmniLoadPriority;
  resolve: () => void;
  reject: (error: Error) => void;
  cleanup: () => void;
}

const ONE_MINUTE_MS = 60_000;
const ONE_HOUR_MS = 3_600_000;

let inFlight = 0;
let throttledCount = 0;
let blockedCount = 0;
let lastDispatchAt = 0;
const requestTimestamps: number[] = [];
const waiters: Waiter[] = [];

function pruneOldTimestamps(now: number): void {
  const cutoff = now - ONE_HOUR_MS;
  while (requestTimestamps.length > 0 && requestTimestamps[0]! < cutoff) {
    requestTimestamps.shift();
  }
}

function countSince(now: number, windowMs: number): number {
  const cutoff = now - windowMs;
  let count = 0;
  for (let i = requestTimestamps.length - 1; i >= 0; i -= 1) {
    if (requestTimestamps[i]! >= cutoff) count += 1;
    else break;
  }
  return count;
}

export function resolveOmniLoadSettings(input?: Partial<OmniLoadSafeguardSettings>): OmniLoadSafeguardSettings {
  const base = defaultOmniLoadSafeguard();
  if (!input) return base;
  const unlocked = input.unlocked !== false;
  return {
    enabled: unlocked ? (typeof input.enabled === 'boolean' ? input.enabled : base.enabled) : true,
    profile: !unlocked && input.profile === 'custom' ? 'normal' : (input.profile ?? base.profile),
    unlocked,
    maxConcurrent: Math.max(1, Math.min(unlocked ? 8 : 2, Math.round(input.maxConcurrent ?? base.maxConcurrent))),
    minIntervalMs: Math.max(
      unlocked ? 0 : 1000,
      Math.min(60_000, Math.round(input.minIntervalMs ?? base.minIntervalMs)),
    ),
    alertPerMinute: Math.max(
      1,
      Math.min(unlocked ? 120 : 15, Math.round(input.alertPerMinute ?? base.alertPerMinute)),
    ),
    alertPerHour: Math.max(5, Math.min(unlocked ? 1000 : 120, Math.round(input.alertPerHour ?? base.alertPerHour))),
    blockOnAlert: typeof input.blockOnAlert === 'boolean' ? input.blockOnAlert : base.blockOnAlert,
  };
}

export function getOmniLoadSnapshot(
  input?: Partial<OmniLoadSafeguardSettings>,
  now = Date.now(),
): OmniLoadSnapshot {
  const settings = resolveOmniLoadSettings(input);
  pruneOldTimestamps(now);
  const lastMinuteCount = countSince(now, ONE_MINUTE_MS);
  const lastHourCount = requestTimestamps.length;
  const minuteUtilizationPct = Math.round((lastMinuteCount / Math.max(1, settings.alertPerMinute)) * 100);
  const hourUtilizationPct = Math.round((lastHourCount / Math.max(1, settings.alertPerHour)) * 100);

  const alerts: string[] = [];
  let level: OmniLoadAlertLevel = 'ok';

  if (lastMinuteCount >= settings.alertPerMinute) {
    level = 'critical';
    alerts.push(
      `High burst rate: ${lastMinuteCount}/${settings.alertPerMinute} requests in the last 1 min exceeds normal load threshold.`,
    );
  } else if (minuteUtilizationPct >= 80) {
    level = 'warn';
    alerts.push(
      `Approaching 1-min load threshold: ${lastMinuteCount}/${settings.alertPerMinute} requests (${minuteUtilizationPct}%).`,
    );
  }

  if (lastHourCount >= settings.alertPerHour) {
    level = 'critical';
    alerts.push(
      `High sustained usage: ${lastHourCount}/${settings.alertPerHour} requests in the last 1 hr exceeds normal load threshold.`,
    );
  } else if (hourUtilizationPct >= 80 && level === 'ok') {
    level = 'warn';
    alerts.push(
      `Approaching 1-hr load threshold: ${lastHourCount}/${settings.alertPerHour} requests (${hourUtilizationPct}%).`,
    );
  }

  if (inFlight > settings.maxConcurrent || waiters.length > 0) {
    if (level === 'ok') level = 'warn';
    alerts.push(
      `Concurrent queue active: ${inFlight} in-flight, ${waiters.length} waiting (cap: ${settings.maxConcurrent}).`,
    );
  }

  return {
    level,
    alerts,
    inFlight,
    queued: waiters.length,
    lastMinuteCount,
    lastHourCount,
    throttledCount,
    blockedCount,
    lastRequestAt: lastDispatchAt || null,
    minuteUtilizationPct,
    hourUtilizationPct,
    settings,
  };
}

function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Aborted while waiting for load safeguard pacing'));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Aborted while waiting for load safeguard pacing'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function waitForConcurrencySlot(priority: OmniLoadPriority, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Aborted while waiting for concurrency slot'));
      return;
    }
    const onAbort = () => {
      const idx = waiters.indexOf(entry);
      if (idx >= 0) waiters.splice(idx, 1);
      reject(new Error('Aborted while waiting for concurrency slot'));
    };
    const entry: Waiter = {
      priority,
      resolve: () => {
        signal?.removeEventListener('abort', onAbort);
        resolve();
      },
      reject: (err) => {
        signal?.removeEventListener('abort', onAbort);
        reject(err);
      },
      cleanup: () => {
        signal?.removeEventListener('abort', onAbort);
      },
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    if (priority === 'interactive') {
      const firstBg = waiters.findIndex((w) => w.priority === 'background');
      if (firstBg >= 0) waiters.splice(firstBg, 0, entry);
      else waiters.push(entry);
    } else {
      waiters.push(entry);
    }
  });
}

function releaseSlot(): void {
  inFlight = Math.max(0, inFlight - 1);
  const next = waiters.shift();
  if (next) {
    next.resolve();
  }
}

export async function acquireOmniLoadSlot(
  input?: Partial<OmniLoadSafeguardSettings>,
  signal?: AbortSignal,
  options: OmniLoadAcquireOptions = {},
): Promise<{ release: () => void; snapshot: OmniLoadSnapshot }> {
  const settings = resolveOmniLoadSettings(input);
  const isRetry = options.isRetry === true;
  const priority: OmniLoadPriority = options.priority ?? 'interactive';
  const now = Date.now();
  pruneOldTimestamps(now);

  if (settings.enabled && settings.blockOnAlert && !isRetry) {
    const pre = getOmniLoadSnapshot(settings, now);
    if (pre.lastMinuteCount >= settings.alertPerMinute || pre.lastHourCount >= settings.alertPerHour) {
      blockedCount += 1;
      const oldestMinIdx = requestTimestamps.findIndex((ts) => ts >= now - ONE_MINUTE_MS);
      const retryAfterMs =
        pre.lastMinuteCount >= settings.alertPerMinute && oldestMinIdx >= 0
          ? Math.max(2000, ONE_MINUTE_MS - (now - requestTimestamps[oldestMinIdx]!))
          : 60_000;
      throw new OmniLoadSafeguardError(
        `OmniSwarm Load Safeguard paused this request (${pre.lastMinuteCount}/${settings.alertPerMinute} per min, ${pre.lastHourCount}/${settings.alertPerHour} per hr). Adjust limits in Settings → OMNI → Omni System → Gateway & Security.`,
        retryAfterMs,
        getOmniLoadSnapshot(settings, now),
      );
    }
  }

  if (settings.enabled) {
    while (inFlight >= settings.maxConcurrent) {
      throttledCount += 1;
      await waitForConcurrencySlot(priority, signal);
    }
  }

  inFlight += 1;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    releaseSlot();
  };

  try {
    if (settings.enabled && !isRetry && settings.minIntervalMs > 0 && lastDispatchAt > 0) {
      const elapsed = Date.now() - lastDispatchAt;
      if (elapsed < settings.minIntervalMs) {
        throttledCount += 1;
        await abortableSleep(settings.minIntervalMs - elapsed, signal);
      }
    }
    const dispatchedAt = Date.now();
    if (!isRetry) {
      lastDispatchAt = dispatchedAt;
      requestTimestamps.push(dispatchedAt);
      pruneOldTimestamps(dispatchedAt);
    }
    return {
      release,
      snapshot: getOmniLoadSnapshot(settings, dispatchedAt),
    };
  } catch (error) {
    release();
    throw error;
  }
}

export function resetOmniLoadStats(): void {
  inFlight = 0;
  throttledCount = 0;
  blockedCount = 0;
  lastDispatchAt = 0;
  requestTimestamps.length = 0;
  for (const w of waiters.splice(0)) {
    w.cleanup();
  }
}
