import { afterEach, describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { parseAddonSettings } from '../addonSettings';
import {
  acquireOmniLoadSlot,
  getOmniLoadSnapshot,
  OmniLoadSafeguardError,
  resetOmniLoadStats,
} from '../proxy/omniLoadGuard';
import { createOmniActions } from '../omniIpc';

const tempDirs: string[] = [];

afterEach(() => {
  resetOmniLoadStats();
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('omniLoadSafeguard settings & runtime guard', () => {
  it('parses and clamps omniLoadSafeguard settings for locked vs unlocked modes', () => {
    const warnings: string[] = [];
    const locked = parseAddonSettings(
      JSON.stringify({
        omniLoadSafeguard: {
          enabled: false,
          profile: 'custom',
          unlocked: false,
          maxConcurrent: 99,
          minIntervalMs: 0,
          alertPerMinute: 60,
          alertPerHour: 500,
          blockOnAlert: true,
        },
      }),
      (w) => warnings.push(w),
    );
    expect(warnings).toEqual([]);
    expect(locked.omniLoadSafeguard).toEqual({
      enabled: true,
      profile: 'normal',
      unlocked: false,
      maxConcurrent: 2,
      minIntervalMs: 1000,
      alertPerMinute: 15,
      alertPerHour: 120,
      blockOnAlert: true,
    });

    const unlocked = parseAddonSettings(
      JSON.stringify({
        omniLoadSafeguard: {
          enabled: false,
          profile: 'custom',
          unlocked: true,
          maxConcurrent: 99,
          minIntervalMs: -50,
          alertPerMinute: 60,
          alertPerHour: 500,
          blockOnAlert: false,
        },
      }),
      (w) => warnings.push(w),
    );
    expect(unlocked.omniLoadSafeguard).toEqual({
      enabled: false,
      profile: 'custom',
      unlocked: true,
      maxConcurrent: 8,
      minIntervalMs: 0,
      alertPerMinute: 60,
      alertPerHour: 500,
      blockOnAlert: false,
    });

    const omittedUnlock = parseAddonSettings(
      JSON.stringify({
        omniLoadSafeguard: {
          enabled: true,
          profile: 'custom',
          maxConcurrent: 4,
          minIntervalMs: 500,
          alertPerMinute: 25,
          alertPerHour: 150,
          blockOnAlert: false,
        },
      }),
      (w) => warnings.push(w),
    );
    expect(warnings).toEqual([]);
    expect(omittedUnlock.omniLoadSafeguard).toEqual({
      enabled: true,
      profile: 'custom',
      unlocked: true,
      maxConcurrent: 4,
      minIntervalMs: 500,
      alertPerMinute: 25,
      alertPerHour: 150,
      blockOnAlert: false,
    });
  });

  it('prioritizes interactive turns ahead of background turns and skips retry pacing/double-count', async () => {
    const cfg = {
      enabled: true,
      profile: 'custom' as const,
      unlocked: true,
      maxConcurrent: 1,
      minIntervalMs: 2500,
      alertPerMinute: 20,
      alertPerHour: 100,
      blockOnAlert: false,
    };

    const order: string[] = [];
    const active = await acquireOmniLoadSlot(cfg, undefined, { priority: 'background' });
    expect(getOmniLoadSnapshot(cfg).lastMinuteCount).toBe(1);

    const bgQueued = acquireOmniLoadSlot(cfg, undefined, { priority: 'background', isRetry: true }).then((slot) => {
      order.push('background');
      return slot;
    });
    const interactiveQueued = acquireOmniLoadSlot(cfg, undefined, { priority: 'interactive', isRetry: true }).then(
      (slot) => {
        order.push('interactive');
        return slot;
      },
    );

    await Promise.resolve();
    active.release();
    const t0 = Date.now();
    const sInteractive = await interactiveQueued;
    expect(Date.now() - t0).toBeLessThan(1000);
    sInteractive.release();
    const sBg = await bgQueued;
    sBg.release();

    expect(order).toEqual(['interactive', 'background']);
    // Retry attempts must not inflate the rolling 1-minute burst count
    expect(getOmniLoadSnapshot(cfg).lastMinuteCount).toBe(1);
  });

  it('transitions from ok -> warn -> critical as rolling request counts cross normal thresholds', async () => {
    const cfg = {
      enabled: true,
      profile: 'custom' as const,
      unlocked: true,
      maxConcurrent: 2,
      minIntervalMs: 0,
      alertPerMinute: 5,
      alertPerHour: 50,
      blockOnAlert: false,
    };

    expect(getOmniLoadSnapshot(cfg).level).toBe('ok');

    for (let i = 0; i < 4; i += 1) {
      const slot = await acquireOmniLoadSlot(cfg);
      slot.release();
    }
    const warnSnap = getOmniLoadSnapshot(cfg);
    expect(warnSnap.lastMinuteCount).toBe(4);
    expect(warnSnap.level).toBe('warn');
    expect(warnSnap.alerts[0]).toContain('Approaching 1-min load threshold');

    const fifth = await acquireOmniLoadSlot(cfg);
    fifth.release();
    const critSnap = getOmniLoadSnapshot(cfg);
    expect(critSnap.lastMinuteCount).toBe(5);
    expect(critSnap.level).toBe('critical');
    expect(critSnap.alerts[0]).toContain('High burst rate');
  });

  it('pauses requests with OmniLoadSafeguardError (429) when blockOnAlert is enabled', async () => {
    const cfg = {
      enabled: true,
      profile: 'custom' as const,
      unlocked: true,
      maxConcurrent: 2,
      minIntervalMs: 0,
      alertPerMinute: 2,
      alertPerHour: 20,
      blockOnAlert: true,
    };

    const s1 = await acquireOmniLoadSlot(cfg);
    s1.release();
    const s2 = await acquireOmniLoadSlot(cfg);
    s2.release();

    await expect(acquireOmniLoadSlot(cfg)).rejects.toBeInstanceOf(OmniLoadSafeguardError);
    expect(getOmniLoadSnapshot(cfg).blockedCount).toBe(1);
  });

  it('enforces maxConcurrent queue ordering and releases cleanly', async () => {
    const cfg = {
      enabled: true,
      profile: 'custom' as const,
      unlocked: true,
      maxConcurrent: 1,
      minIntervalMs: 0,
      alertPerMinute: 20,
      alertPerHour: 100,
      blockOnAlert: false,
    };

    const order: string[] = [];
    const first = await acquireOmniLoadSlot(cfg);
    order.push('first-acquired');

    const secondPromise = acquireOmniLoadSlot(cfg).then((slot) => {
      order.push('second-acquired');
      return slot;
    });

    await Promise.resolve();
    expect(getOmniLoadSnapshot(cfg).inFlight).toBe(1);
    expect(getOmniLoadSnapshot(cfg).queued).toBe(1);

    first.release();
    const second = await secondPromise;
    expect(order).toEqual(['first-acquired', 'second-acquired']);
    second.release();
    expect(getOmniLoadSnapshot(cfg).inFlight).toBe(0);
    expect(getOmniLoadSnapshot(cfg).throttledCount).toBeGreaterThanOrEqual(1);
  });

  it('persists omniLoadSafeguard and exposes live status/reset via omni:* IPC', async () => {
    const configDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-load-ipc-')));
    tempDirs.push(configDir);

    const actions = createOmniActions({
      configDir,
      adminFetch: async () => ({ ok: true, status: 200, data: { ok: true } }),
      gatewayFetch: async () => ({ ok: true, status: 200, data: { ok: true } }),
      readToken: () => 'omni_secret_test_1234',
      fs,
      writeClipboard: () => {},
    });

    const saved = (await actions['omni:routing-save']({
      omniLoadSafeguard: {
        enabled: true,
        profile: 'conservative',
        maxConcurrent: 1,
        minIntervalMs: 4000,
        alertPerMinute: 5,
        alertPerHour: 35,
        blockOnAlert: true,
      },
    })) as Record<string, unknown>;
    expect(saved.ok).toBe(true);

    const loadStatus = (await actions['omni:load-status']()) as Record<string, unknown>;
    expect(loadStatus.ok).toBe(true);
    expect(loadStatus.settings).toMatchObject({
      profile: 'conservative',
      maxConcurrent: 1,
      minIntervalMs: 4000,
      alertPerMinute: 5,
      alertPerHour: 35,
      blockOnAlert: true,
    });

    const resetRes = (await actions['omni:load-reset']()) as Record<string, unknown>;
    expect(resetRes.ok).toBe(true);
    expect(resetRes.lastMinuteCount).toBe(0);
  });
});
