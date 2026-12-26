import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as asar from '@electron/asar';
import {
  deploy,
  fingerprint,
  omniBinName,
  parseArgs,
  preflight,
  REQUIRED_BUILD_FILES,
  resolveOmniBin,
  stateDirectory,
} from '../../scripts/deploy.mjs';

vi.setConfig({ testTimeout: 20000 });

const roots: string[] = [];

function put(filename: string, contents: string | Buffer) {
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  fs.writeFileSync(filename, contents);
}

async function createFixture(options: { existingOmniBin?: Buffer; platform?: NodeJS.Platform } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'antigravity-omni-bin-test-'));
  roots.push(root);
  const resources = path.join(root, 'App', 'resources');
  const dist = path.join(root, 'build');
  for (const file of REQUIRED_BUILD_FILES) put(path.join(dist, file), `// patch ${file}\n`);

  const source = fs.mkdtempSync(path.join(root, 'vendor-'));
  put(path.join(source, 'package.json'), JSON.stringify({ version: '2.0.1', main: 'dist/main.js' }));
  put(
    path.join(source, 'dist/main.js'),
    `// original 2.0.1\nconst electron_1 = require('electron');\nelectron_1.app.whenReady().then(async () => { /* vendor boot */ });\n`,
  );
  put(
    path.join(source, 'dist/preload.js'),
    `// original preload\nconst electron_1 = require('electron');\nelectron_1.contextBridge.exposeInMainWorld('wsl', { getState: () => electron_1.ipcRenderer.invoke('wsl:get-state') });\n`,
  );
  put(
    path.join(source, 'dist/languageServer.js'),
    `// original server\nfunction startLanguageServer(port, csrf, options = {}) {\n const { headless, wsl } = options;\n return new Promise((resolve) => {\n const args = ['--https_server_port', String(port), '--api_server_url', 'https://generativelanguage.googleapis.com', '--cloud_code_endpoint', 'https://daily-cloudcode-pa.googleapis.com', '--enable_sidecars'];\n resolve({ port, args });\n });\n}\n`,
  );
  put(path.join(source, 'dist/ipcHandlers.js'), '// vendor IPC\n');
  put(path.join(source, 'dist/utils.js'), '// vendor utils\n');
  put(path.join(source, 'native/helper.dat'), 'native 2.0.1');

  fs.mkdirSync(resources, { recursive: true });
  await asar.createPackageWithOptions(source, path.join(resources, 'app.asar'), { unpackDir: 'native' });
  asar.uncache(path.join(resources, 'app.asar'));

  const platform = options.platform || process.platform;
  if (options.existingOmniBin) {
    put(path.join(resources, 'bin', omniBinName(platform)), options.existingOmniBin);
  }
  return { root, resources, dist, platform };
}

afterEach(() => {
  asar.uncacheAll();
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe('REQUIRED_BUILD_FILES for OmniSwarm integration', () => {
  it('includes omniSidecar.js, omniBootstrap.js, and omniIpc.js', () => {
    expect(REQUIRED_BUILD_FILES).toContain('omniSidecar.js');
    expect(REQUIRED_BUILD_FILES).toContain('omniBootstrap.js');
    expect(REQUIRED_BUILD_FILES).toContain('omniIpc.js');
    expect(REQUIRED_BUILD_FILES).toContain('proxy/omniLoadGuard.js');
  });
});

describe('parseArgs for --omni-bin and --no-omni-bin', () => {
  it('parses --omni-bin and --no-omni-bin flags', () => {
    expect(parseArgs(['--resources', 'C:\\App\\resources', '--omni-bin', 'C:\\Path With Spaces\\omniswarm.exe'])).toEqual({
      resources: 'C:\\App\\resources',
      omniBin: 'C:\\Path With Spaces\\omniswarm.exe',
    });
    expect(parseArgs(['--no-omni-bin', '--check'])).toEqual({
      noOmniBin: true,
      check: true,
    });
  });

  it('rejects missing --omni-bin value and conflicting combinations', () => {
    expect(() => parseArgs(['--omni-bin'])).toThrow('USAGE');
    expect(() => parseArgs(['--omni-bin', '--check'])).toThrow('USAGE');
    expect(() => parseArgs(['--omni-bin', 'a.exe', '--no-omni-bin'])).toThrow('USAGE');
    expect(() => parseArgs(['--restore', '--omni-bin', 'a.exe'])).toThrow('USAGE');
    expect(() => parseArgs(['--restore', '--no-omni-bin'])).toThrow('USAGE');
  });
});

describe('resolveOmniBin and platform naming', () => {
  it('maps platform to omniswarm.exe on win32 and omniswarm on non-win32', () => {
    expect(omniBinName('win32')).toBe('omniswarm.exe');
    expect(omniBinName('linux')).toBe('omniswarm');
    expect(omniBinName('darwin')).toBe('omniswarm');
  });

  it('auto-detects prebuilt binary when present and returns null when absent or skipped', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'antigravity-omni-bin-test-'));
    roots.push(root);
    const prebuiltDir = path.join(root, 'prebuilt-bin');
    fs.mkdirSync(prebuiltDir, { recursive: true });

    expect(resolveOmniBin({ prebuiltDir, platform: 'win32' })).toBeNull();
    expect(resolveOmniBin({ prebuiltDir, platform: 'linux' })).toBeNull();

    const winExe = path.join(prebuiltDir, 'omniswarm.exe');
    const unixBin = path.join(prebuiltDir, 'omniswarm');
    put(winExe, Buffer.from('MZ-fake-win-omniswarm'));
    put(unixBin, Buffer.from('#!/bin/sh\necho omniswarm\n'));

    expect(resolveOmniBin({ prebuiltDir, platform: 'win32' })).toBe(winExe);
    expect(resolveOmniBin({ prebuiltDir, platform: 'linux' })).toBe(unixBin);
    expect(resolveOmniBin({ prebuiltDir, platform: 'darwin' })).toBe(unixBin);
    expect(resolveOmniBin({ prebuiltDir, platform: 'win32', noOmniBin: true })).toBeNull();
  });

  it('validates explicit --omni-bin path and throws OMNI_BIN_NOT_FOUND when missing or empty', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'antigravity-omni-bin-test-'));
    roots.push(root);
    const valid = path.join(root, 'custom-omniswarm.exe');
    const empty = path.join(root, 'empty.exe');
    put(valid, Buffer.from('MZ-custom'));
    put(empty, Buffer.alloc(0));

    expect(resolveOmniBin({ omniBin: valid })).toBe(valid);
    expect(() => resolveOmniBin({ omniBin: path.join(root, 'missing.exe') })).toThrow('OMNI_BIN_NOT_FOUND');
    expect(() => resolveOmniBin({ omniBin: empty })).toThrow('OMNI_BIN_NOT_FOUND');
  });
});

describe('bundling omniswarm binary into resources/bin and restore cleanup', () => {
  it('installs explicit --omni-bin into resources/bin and cleanly removes it on --restore', async () => {
    const f = await createFixture();
    const customBin = path.join(f.root, 'custom-omniswarm.exe');
    const payload = Buffer.from('MZ-omniswarm-v1');
    put(customBin, payload);

    const original = fingerprint(f.resources, f.platform);
    expect(original.omniBin).toBeNull();

    const targetBin = path.join(f.resources, 'bin', omniBinName(f.platform));
    const checkResult = await deploy({ resources: f.resources, dist: f.dist, omniBin: customBin, check: true });
    expect(checkResult.action).toBe('check');
    expect(checkResult.omniBin).toBe(customBin);
    expect(fs.existsSync(targetBin)).toBe(false);

    const applyResult = await deploy({ resources: f.resources, dist: f.dist, omniBin: customBin });
    expect(applyResult.action).toBe('apply');
    expect(applyResult.omniBin).toBe(targetBin);
    expect(fs.existsSync(targetBin)).toBe(true);
    expect(fs.readFileSync(targetBin)).toEqual(payload);
    expect(fingerprint(f.resources, f.platform).omniBin).not.toBeNull();

    await deploy({ resources: f.resources, restore: true });
    expect(fs.existsSync(targetBin)).toBe(false);
    expect(fs.existsSync(path.join(f.resources, 'bin'))).toBe(false);
    expect(fingerprint(f.resources, f.platform)).toEqual(original);
    expect(fs.existsSync(stateDirectory(f.resources))).toBe(false);
  });

  it('auto-detects prebuilt binary and skips bundling when --no-omni-bin is set', async () => {
    const f = await createFixture();
    const prebuiltDir = path.join(f.root, 'prebuilt-bin');
    const payload = Buffer.from('MZ-prebuilt-auto');
    put(path.join(prebuiltDir, omniBinName(f.platform)), payload);
    const targetBin = path.join(f.resources, 'bin', omniBinName(f.platform));

    await deploy({ resources: f.resources, dist: f.dist, prebuiltDir, noOmniBin: true });
    expect(fs.existsSync(targetBin)).toBe(false);
    expect(fingerprint(f.resources, f.platform).omniBin).toBeNull();

    await deploy({ resources: f.resources, dist: f.dist, prebuiltDir });
    expect(fs.existsSync(targetBin)).toBe(true);
    expect(fs.readFileSync(targetBin)).toEqual(payload);

    // Re-deploying with --no-omni-bin removes the previously bundled binary.
    await deploy({ resources: f.resources, dist: f.dist, prebuiltDir, noOmniBin: true });
    expect(fs.existsSync(targetBin)).toBe(false);
  });

  it('bundles non-win32 omniswarm binary without .exe extension and cleans up on restore', async () => {
    const f = await createFixture({ platform: 'linux' });
    const prebuiltDir = path.join(f.root, 'prebuilt-bin');
    const payload = Buffer.from('#!/bin/sh\necho omni\n');
    put(path.join(prebuiltDir, 'omniswarm'), payload);
    const targetBin = path.join(f.resources, 'bin', 'omniswarm');

    const pre = preflight({ resources: f.resources, dist: f.dist, prebuiltDir, platform: 'linux' });
    expect(pre.omniBinSource).toBe(path.join(prebuiltDir, 'omniswarm'));

    await deploy({ resources: f.resources, dist: f.dist, prebuiltDir, platform: 'linux' });
    expect(fs.existsSync(targetBin)).toBe(true);
    expect(fs.readFileSync(targetBin)).toEqual(payload);

    await deploy({ resources: f.resources, restore: true, platform: 'linux' });
    expect(fs.existsSync(targetBin)).toBe(false);
  });

  it('backs up an existing omniswarm binary and restores its exact original bytes on --restore', async () => {
    const originalPayload = Buffer.from('MZ-original-omniswarm');
    const updatedPayload = Buffer.from('MZ-updated-omniswarm-v2');
    const f = await createFixture({ existingOmniBin: originalPayload });
    const targetBin = path.join(f.resources, 'bin', omniBinName(f.platform));
    const customBin = path.join(f.root, 'updated-omniswarm.exe');
    put(customBin, updatedPayload);

    const original = fingerprint(f.resources, f.platform);
    expect(original.omniBin).not.toBeNull();

    await deploy({ resources: f.resources, dist: f.dist, omniBin: customBin });
    expect(fs.readFileSync(targetBin)).toEqual(updatedPayload);

    await deploy({ resources: f.resources, restore: true });
    expect(fs.readFileSync(targetBin)).toEqual(originalPayload);
    expect(fingerprint(f.resources, f.platform)).toEqual(original);
  });

  it('rolls back bundled omniswarm binary if the final state swap fails', async () => {
    const f = await createFixture();
    const customBin = path.join(f.root, 'omniswarm.exe');
    put(customBin, Buffer.from('MZ-rollback-test'));
    const original = fingerprint(f.resources, f.platform);
    const targetBin = path.join(f.resources, 'bin', omniBinName(f.platform));

    await expect(
      deploy(
        { resources: f.resources, dist: f.dist, omniBin: customBin },
        {
          rename: (source: string, destination: string) => {
            if (source.endsWith('state.json') && destination.endsWith('state.json'))
              throw new Error('simulated state swap failure');
            fs.renameSync(source, destination);
          },
        },
      ),
    ).rejects.toThrow('simulated state swap failure');

    expect(fs.existsSync(targetBin)).toBe(false);
    expect(fingerprint(f.resources, f.platform)).toEqual(original);
  });

  it('refuses --restore if the bundled omniswarm binary was modified externally', async () => {
    const f = await createFixture();
    const customBin = path.join(f.root, 'omniswarm.exe');
    put(customBin, Buffer.from('MZ-initial-bundle'));
    const targetBin = path.join(f.resources, 'bin', omniBinName(f.platform));

    await deploy({ resources: f.resources, dist: f.dist, omniBin: customBin });
    put(targetBin, Buffer.from('MZ-external-tamper'));

    await expect(deploy({ resources: f.resources, restore: true })).rejects.toThrow('RESTORE_REFUSED');
  });
});
