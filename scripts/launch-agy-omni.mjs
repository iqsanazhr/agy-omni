#!/usr/bin/env node
/**
 * Self-healing resilient launcher for Antigravity Omni (`agy-omni`).
 *
 * - Checks `<appDir>/resources/app.asar` header in <10ms.
 * - If an Antigravity update replaced `app.asar` and removed the patch, automatically
 *   re-runs `scripts/deploy.mjs --patch-language-server` before launching Antigravity.
 * - With `--sync-from-original`, detects when the unmodified vendor Antigravity install
 *   has a newer version, copies it into `<appDir>`, and re-applies the patch cleanly.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const opts = {
    appDir: 'C:\\Apps\\AGY-Addon',
    originalDir: path.join(process.env.LOCALAPPDATA || '', 'Programs', 'antigravity'),
    omniBin: path.resolve(repoRoot, '..', 'prebuilt-bin', 'omniswarm.exe'),
    syncFromOriginal: false,
    checkOnly: false,
    noLaunch: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--app-dir' && argv[i + 1]) opts.appDir = path.resolve(argv[++i]);
    else if (arg === '--original-dir' && argv[i + 1]) opts.originalDir = path.resolve(argv[++i]);
    else if (arg === '--omni-bin' && argv[i + 1]) opts.omniBin = path.resolve(argv[++i]);
    else if (arg === '--sync-from-original') opts.syncFromOriginal = true;
    else if (arg === '--check') opts.checkOnly = true;
    else if (arg === '--no-launch') opts.noLaunch = true;
  }
  return opts;
}

function readAsarHeader(asarPath) {
  const fd = fs.openSync(asarPath, 'r');
  try {
    const prefix = Buffer.alloc(16);
    if (fs.readSync(fd, prefix, 0, 16, 0) !== 16) throw new Error('Incomplete asar header');
    const length = prefix.readUInt32LE(12);
    if (length > 64 * 1024 * 1024) throw new Error('Asar header too large');
    const header = Buffer.alloc(length);
    if (fs.readSync(fd, header, 0, length, 16) !== length) throw new Error('Incomplete asar header body');
    return JSON.parse(header.toString('utf8'));
  } finally {
    fs.closeSync(fd);
  }
}

function isAsarPatched(asarPath) {
  if (!fs.existsSync(asarPath)) return false;
  try {
    const header = readAsarHeader(asarPath);
    return Boolean(header?.files?.dist?.files?.modelPatch?.files?.['desktop.js']);
  } catch {
    return false;
  }
}

function readAsarVersion(asarPath) {
  if (!fs.existsSync(asarPath)) return null;
  try {
    const header = readAsarHeader(asarPath);
    const pkgMeta = header?.files?.['package.json'];
    if (!pkgMeta || typeof pkgMeta.size !== 'number') return null;
    const fd = fs.openSync(asarPath, 'r');
    try {
      const prefix = Buffer.alloc(16);
      fs.readSync(fd, prefix, 0, 16, 0);
      const headerSize = prefix.readUInt32LE(4) + 8;
      const buf = Buffer.alloc(pkgMeta.size);
      fs.readSync(fd, buf, 0, pkgMeta.size, headerSize + Number(pkgMeta.offset || 0));
      const pkg = JSON.parse(buf.toString('utf8'));
      return typeof pkg.version === 'string' ? pkg.version : null;
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return null;
  }
}

function runDeploy(resourcesDir, omniBin) {
  const args = [
    path.join(repoRoot, 'scripts', 'deploy.mjs'),
    '--patch-language-server',
    '--resources',
    resourcesDir,
  ];
  if (omniBin && fs.existsSync(omniBin)) {
    args.push('--omni-bin', omniBin);
  }
  console.log(`[AGY-Omni Launcher] Re-applying patch to ${resourcesDir}...`);
  execFileSync(process.execPath, args, { cwd: repoRoot, stdio: 'inherit' });
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const resourcesDir = path.join(opts.appDir, 'resources');
  const asarPath = path.join(resourcesDir, 'app.asar');
  const exePath = path.join(opts.appDir, 'Antigravity.exe');

  if (!fs.existsSync(exePath)) {
    console.error(`[AGY-Omni Launcher] Target Antigravity executable not found: ${exePath}`);
    process.exit(1);
  }

  let patched = isAsarPatched(asarPath);
  const currentVer = readAsarVersion(asarPath);
  const origAsar = path.join(opts.originalDir, 'resources', 'app.asar');
  const origVer = readAsarVersion(origAsar);

  console.log(
    `[AGY-Omni Launcher] Target: ${opts.appDir} (v${currentVer || 'unknown'}, patched=${patched})` +
      (origVer ? ` | Vendor install: v${origVer}` : ''),
  );

  if (opts.checkOnly) {
    process.exit(patched ? 0 : 2);
  }

  if (opts.syncFromOriginal && origVer && origVer !== currentVer && fs.existsSync(opts.originalDir)) {
    console.log(`[AGY-Omni Launcher] Syncing newer Antigravity v${origVer} from ${opts.originalDir} -> ${opts.appDir}...`);
    fs.cpSync(opts.originalDir, opts.appDir, { recursive: true, force: true });
    patched = false;
  }

  if (!patched) {
    console.log('[AGY-Omni Launcher] Patch missing (likely replaced by an Antigravity update). Self-healing now...');
    runDeploy(resourcesDir, opts.omniBin);
  }

  if (!opts.noLaunch) {
    console.log(`[AGY-Omni Launcher] Launching ${exePath}...`);
    const child = spawn(exePath, [], { detached: true, stdio: 'ignore' });
    child.unref();
  }
}

main();
