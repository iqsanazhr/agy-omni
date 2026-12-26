import { afterEach, describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  ADDON_SETTINGS_FILE,
  isLoopbackApiUrl,
  isLoopbackHostname,
  parseAddonSettings,
  readAddonSettings,
} from '../addonSettings';
import { createModelActions } from '../modelActions';
import type { createModelManager } from '../modelManagement';

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('Offline Mode settings, loopback guards, and IPC persistence', () => {
  it('validates loopback hostnames and API URLs strictly', () => {
    expect(isLoopbackHostname('127.0.0.1')).toBe(true);
    expect(isLoopbackHostname('localhost')).toBe(true);
    expect(isLoopbackHostname('::1')).toBe(true);
    expect(isLoopbackHostname('[::1]')).toBe(true);
    expect(isLoopbackHostname('127.0.0.1.evil.com')).toBe(false);
    expect(isLoopbackHostname('daily-cloudcode-pa.googleapis.com')).toBe(false);

    expect(isLoopbackApiUrl('http://127.0.0.1:11434/v1')).toBe(true);
    expect(isLoopbackApiUrl('http://localhost:1234/v1')).toBe(true);
    expect(isLoopbackApiUrl('https://api.openai.com/v1')).toBe(false);
    expect(isLoopbackApiUrl('https://generativelanguage.googleapis.com/v1beta')).toBe(false);
    expect(isLoopbackApiUrl('not-a-url')).toBe(false);
  });

  it('parses offlineMode and blockAutoUpdate booleans cleanly in addon_settings.json', () => {
    const warnings: string[] = [];
    const parsed = parseAddonSettings(
      JSON.stringify({ offlineMode: true, blockAutoUpdate: false }),
      (w) => warnings.push(w),
    );
    expect(warnings).toEqual([]);
    expect(parsed.offlineMode).toBe(true);
    expect(parsed.blockAutoUpdate).toBe(false);
  });

  it('toggles and persists offlineMode via storage:get-offline-mode / storage:set-offline-mode', () => {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'agy-offline-test-')));
    tempDirs.push(dir);
    const modelsFile = path.join(dir, 'custom_models.json');
    const mockManager = {
      store: {
        filename: modelsFile,
        list: () => [],
        read: () => [],
        delete: () => {},
        export: () => ({}),
        import: () => 0,
      },
    } as unknown as ReturnType<typeof createModelManager>;

    const actions = createModelActions(mockManager);
    expect(actions['storage:get-offline-mode']()).toMatchObject({ ok: true, offlineMode: false });

    const enabled = actions['storage:set-offline-mode']({ offlineMode: true }) as Record<string, unknown>;
    expect(enabled).toMatchObject({ ok: true, success: true, offlineMode: true });

    const persisted = readAddonSettings(fs, path.join(dir, ADDON_SETTINGS_FILE));
    expect(persisted.offlineMode).toBe(true);
    expect(actions['storage:get-offline-mode']()).toMatchObject({ ok: true, offlineMode: true });
  });
});
