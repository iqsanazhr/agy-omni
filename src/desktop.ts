/** Custom-model integration installed alongside the current vendor desktop runtime. */
import { app, dialog, session } from 'electron';
import { registerCustomModelHandlers } from './customIpc';
import { getProxyPort, setLanguageServerPortResolver, stopProxy } from './proxy';
import { startPatchWatch } from './patchWatch';

function loadOmniSidecar(): typeof import('./omniSidecar') | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('./omniSidecar') ?? null;
  } catch {
    return null;
  }
}

function loadOmniBootstrap(): typeof import('./omniBootstrap') | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('./omniBootstrap') ?? null;
  } catch {
    return null;
  }
}

let installed = false;

export function install(getLanguageServerPort: () => number): void {
  if (installed) return;
  installed = true;
  setLanguageServerPortResolver(getLanguageServerPort);
  registerCustomModelHandlers();

  // Registered before the vendor's ready callback, without replacing its startup,
  // updater, WSL integration, certificate policy, or window configuration.
  void app.whenReady().then(() => {
    // Start embedded OmniSwarm sidecar and sync its models without blocking desktop launch.
    const omniSidecar = loadOmniSidecar();
    const omniBootstrap = loadOmniBootstrap();
    if (omniSidecar) {
      void omniSidecar
        .startOmniSidecar()
        .then((sidecarState) =>
          omniBootstrap?.syncOmniSwarmModels({
            dataDir: sidecarState.dataDir,
            gatewayPort: sidecarState.gatewayPort,
          }),
        )
        .catch((error) => {
          console.error('[OmniSidecar] Non-fatal startup/sync error:', error instanceof Error ? error.message : String(error));
        });
    }
    // Linux: tell the user when a package upgrade removed the patch under the running app (#115).
    startPatchWatch();
    session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
      const proxyPort = getProxyPort();
      const lsPort = getLanguageServerPort();
      if (!proxyPort || !lsPort) return callback({});
      const url = new URL(details.url);
      if (
        !['http:', 'https:'].includes(url.protocol) ||
        !['127.0.0.1', 'localhost'].includes(url.hostname) ||
        Number(url.port) !== lsPort
      ) {
        return callback({});
      }
      if (/(?:\/|\.)LanguageServerService\/SetCloudCodeURL$/.test(url.pathname)) {
        callback({ cancel: true });
      } else if (/(?:\/|\.)LanguageServerService\/GetAvailableModels$/.test(url.pathname)) {
        (callback as (value: { redirectURL: string }) => void)({
          redirectURL: `http://127.0.0.1:${proxyPort}/GetAvailableModels?ls=${encodeURIComponent(details.url)}`,
        });
      } else callback({});
    });
  });

  app.on('browser-window-created', (_event, win) => {
    win.webContents.on('did-fail-load', (_event, code, description, _url, isMainFrame) => {
      if (!isMainFrame || code === -3 || win.isDestroyed()) return;
      console.error('[Model Patch] Desktop page failed to load:', code, description);
      dialog.showErrorBox(
        'Antigravity could not load',
        `${description} (${code})\n\nCheck the Electron and language-server logs. ` +
          'If this began after an update, reinstall a clean vendor build and run the patch preflight again.',
      );
    });
    win.webContents.on('preload-error', (_event, _preload, error) => {
      console.error('[Model Patch] Preload failed:', error);
    });
  });
  app.on('will-quit', () => {
    void stopProxy();
    const omniSidecar = loadOmniSidecar();
    if (omniSidecar) void omniSidecar.stopOmniSidecar();
  });
}
