// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const preloadCode = ts.transpileModule(readFileSync(path.resolve('src/customPreload.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

type InvokeHandler = (channel: string, ...args: unknown[]) => unknown;

async function flushMicrotasks(ticks = 6): Promise<void> {
  for (let i = 0; i < ticks; i += 1) {
    await Promise.resolve();
  }
}

function defaultInvokeHandler(channel: string, payload?: Record<string, unknown>): unknown {
  switch (channel) {
    case 'storage:get-custom-models':
      return [];
    case 'storage:get-provider-presets':
      return [];
    case 'storage:get-omniswarm-quota':
    case 'omni:quota-get':
      return {
        ok: true,
        synced_at: Math.floor(Date.now() / 1000),
        accounts: [
          {
            id: 'acc-1',
            label: 'Primary Pro',
            tier: 'Pro',
            realtime_quota: {
              subscription_tier: 'Pro',
              five_hourly_pct: 25,
              weekly_pct: 10,
              five_hourly_remaining: '75%',
              weekly_remaining: '90%',
              synced_at: Math.floor(Date.now() / 1000),
            },
          },
        ],
      };
    case 'omni:engine-status':
      return {
        status: 'running',
        version: '0.9.5',
        dataDir: 'C:\\Users\\dev\\.omniswarm',
        gatewayPort: 8765,
        adminPort: 8766,
        mcpPort: 8767,
        active_transport: 'http2-curl-impersonate',
      };
    case 'omni:gateway-status':
      return {
        ok: true,
        gateway_port: 8765,
        active_transport: 'http2-curl-impersonate',
        accounts_in_pool: 2,
        routing_strategy: 'round_robin',
      };
    case 'omni:engine-restart':
      return { ok: true, status: 'running' };
    case 'omni:engine-doctor':
      return {
        ok: true,
        checks: [
          { name: 'Loopback Gateway', ok: true, message: 'Listening on 127.0.0.1:8765' },
          { name: 'Admin API', ok: true, message: 'Authorized' },
        ],
      };
    case 'omni:models-sync':
      return { ok: true, count: 4 };
    case 'omni:accounts-list':
      return {
        ok: true,
        accounts: [
          {
            id: 'acc-1',
            label: 'Primary Pro',
            email: 'pro@example.com',
            tier: 'Pro',
            status: 'active',
            enabled: true,
            max_concurrency: 3,
            cooldown_remaining_secs: 45,
          },
        ],
      };
    case 'omni:accounts-login':
    case 'omni:accounts-add-cookie':
    case 'omni:accounts-patch':
    case 'omni:accounts-sync':
    case 'omni:accounts-verify-all':
    case 'omni:accounts-clear-cooldown':
    case 'omni:accounts-delete':
      return { ok: true, received: payload };
    case 'omni:providers-list':
      return {
        ok: true,
        providers: [
          {
            id: 'prov-1',
            name: 'OpenRouter',
            base_url: 'https://openrouter.ai/api/v1',
            api_key_masked: 'env:OPENROUTER_API_KEY',
            wire_api: 'openai',
            enabled: true,
            models: ['deepseek/deepseek-r1'],
          },
        ],
      };
    case 'omni:providers-scan':
      return {
        ok: true,
        models: [{ id: 'anthropic/claude-sonnet-4' }, { id: 'openai/gpt-5' }],
      };
    case 'omni:providers-upsert':
    case 'omni:providers-delete':
      return { ok: true };
    case 'omni:routing-get':
      return {
        ok: true,
        subagentTypeMap: { '*': 'models/omniswarm-helium-task', browser: 'inherit' },
        subagentTierMap: { flash: 'models/omniswarm-helium-task' },
        nativeOverflowModel: 'models/omniswarm-helium-task',
        omniHybridCursor: true,
        routing_strategy: 'least_used',
      };
    case 'omni:routing-save':
      return { ok: true };
    case 'omni:security-status':
      return {
        ok: true,
        ports: { gateway: 8765, admin: 8766, mcp: 8767 },
        tokens: { gateway: 'omni_gw_••••1234', admin: 'omni_ad_••••5678', mcp: 'omni_mc_••••9999' },
        mcp_hardening: { exposure_mode: 'loopback_only' },
      };
    case 'omni:security-copy-token':
    case 'omni:security-rotate-mcp-token':
      return { ok: true };
    default:
      return { ok: true };
  }
}

function mountPreloadWithDom(html: string, customInvoke?: InvokeHandler) {
  document.head.innerHTML = '';
  document.body.innerHTML = html;
  const invoke = vi.fn(async (channel: string, ...args: unknown[]) => {
    if (customInvoke) return customInvoke(channel, ...args);
    return defaultInvokeHandler(channel, args[0] as Record<string, unknown> | undefined);
  });
  runInNewContext(preloadCode, {
    exports: {},
    require: (id: string) => {
      if (id !== 'electron') throw new Error(`Unexpected preload dependency: ${id}`);
      return {
        contextBridge: { exposeInMainWorld: vi.fn() },
        ipcRenderer: { invoke },
        webFrame: {},
      };
    },
    window,
    document,
    location: window.location,
    HTMLElement: window.HTMLElement,
    HTMLButtonElement: window.HTMLButtonElement,
    HTMLInputElement: window.HTMLInputElement,
    HTMLSelectElement: window.HTMLSelectElement,
    HTMLTextAreaElement: window.HTMLTextAreaElement,
    MutationObserver: window.MutationObserver,
    Event: window.Event,
    CustomEvent: window.CustomEvent,
    Node: window.Node,
    SVGElement: window.SVGElement,
    setTimeout,
    clearTimeout,
    setInterval: vi.fn(() => 1),
    clearInterval: vi.fn(),
    XMLHttpRequest: window.XMLHttpRequest,
    URL,
    Request: globalThis.Request,
    Response: globalThis.Response,
    console,
  });
  return { invoke };
}

const SETTINGS_MODAL_WITH_SIDEBAR = `
  <div role="dialog" aria-label="Settings" aria-modal="true">
    <div class="settings-layout">
      <nav aria-label="Settings navigation">
        <button type="button" id="nav-general">General</button>
        <button type="button" id="nav-models">Models</button>
        <button type="button" id="nav-usage">Usage</button>
      </nav>
      <main id="settings-content-pane">
        <section id="native-models-pane">
          <h2>Models</h2>
          <p>Native models settings</p>
        </section>
      </main>
    </div>
  </div>
`;

afterEach(() => {
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

describe('Omni System native Settings UI', () => {
  it('injects native Omni System sidebar item, switches view cleanly, and obeys CSS motion guardrails', async () => {
    const { invoke } = mountPreloadWithDom(SETTINGS_MODAL_WITH_SIDEBAR);
    await flushMicrotasks();

    const navBtn = document.getElementById('agy-omni-nav-item') as HTMLButtonElement | null;
    const panel = document.getElementById('agy-omni-system-panel');
    const nativePane = document.getElementById('native-models-pane') as HTMLElement | null;
    const customModels = document.getElementById('agy-custom-models-section');

    expect(navBtn).not.toBeNull();
    expect(navBtn?.textContent).toContain('Omni System');
    expect(panel).not.toBeNull();
    expect(panel?.hidden).toBe(true);
    // Existing Custom Models section remains intact (zero regressions)
    expect(customModels).not.toBeNull();

    // Verify CSS rules: capsule rounded subtabs, no transition: all, no scale(0), respects prefers-reduced-motion
    const styleText = document.getElementById('agy-manager-style')?.textContent || '';
    expect(styleText).toMatch(/\.agy-omni-subtabs\{[^}]*border-radius:9999px/i);
    expect(styleText).toMatch(/\.agy-omni-subtab\{[^}]*border-radius:9999px/i);
    expect(styleText).not.toMatch(/transition\s*:\s*all/i);
    expect(styleText).not.toMatch(/scale\(\s*0\s*\)/i);
    expect(styleText).toMatch(/prefers-reduced-motion\s*:\s*reduce/i);

    // Open Omni System tab
    navBtn!.click();
    await flushMicrotasks(10);

    expect(panel?.hidden).toBe(false);
    expect(nativePane?.hidden).toBe(true);
    expect(panel?.querySelector('iframe')).toBeNull();
    expect(invoke).toHaveBeenCalledWith('omni:engine-status');
    expect(invoke).toHaveBeenCalledWith('omni:gateway-status');
    expect(invoke).toHaveBeenCalledWith('omni:quota-get', { refresh: false });
    expect(panel?.textContent).toContain('OmniSwarm Engine');
    expect(panel?.textContent).not.toContain('Running');
    expect(panel?.textContent).toContain('0.9.5');
    expect(panel?.textContent).toContain('http2-curl-impersonate');
    expect(panel?.textContent).toContain('Five Hour Limit Remaining');
    expect(panel?.textContent).toContain('Weekly Limit Remaining');
    // Quota account header displays provider badge + tier badge (Free/Plus/Pro/Ultra)
    const overviewAccHead = panel!.querySelector('.agy-omni-quota-acc-head')!;
    const overviewBadges = overviewAccHead.querySelectorAll('.agy-pool-badge');
    expect(overviewBadges).toHaveLength(2);
    expect(overviewBadges[0].textContent).toBe('GEMINI');
    expect(overviewBadges[1].textContent).toBe('Pro');

    // Trigger Restart Engine, Run Doctor, and Refresh Quota
    const buttons = Array.from(panel!.querySelectorAll<HTMLButtonElement>('button'));
    buttons.find((b) => b.textContent === 'Restart Engine')!.click();
    await flushMicrotasks(8);
    expect(invoke).toHaveBeenCalledWith('omni:engine-restart');

    Array.from(panel!.querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => b.textContent === 'Run Doctor')!
      .click();
    await flushMicrotasks(8);
    expect(invoke).toHaveBeenCalledWith('omni:engine-doctor');
    expect(panel?.textContent).toContain('Loopback Gateway');

    Array.from(panel!.querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => b.textContent === 'Refresh Quota')!
      .click();
    await flushMicrotasks(8);
    expect(invoke).toHaveBeenCalledWith('omni:quota-get', { refresh: true });

    // Clicking another sidebar item restores native content and hides Omni System
    (document.getElementById('nav-general') as HTMLButtonElement).click();
    expect(panel?.hidden).toBe(true);
    expect(nativePane?.hidden).toBe(false);
  });

  it('falls back gracefully inside Settings content when sidebar nav is absent', async () => {
    const { invoke } = mountPreloadWithDom(`
      <div role="dialog" aria-label="Settings" aria-modal="true">
        <section>
          <h2>Models</h2>
          <p>No sidebar nav here</p>
        </section>
      </div>
    `);
    await flushMicrotasks(10);

    const panel = document.getElementById('agy-omni-system-panel');
    expect(panel).not.toBeNull();
    expect(panel?.hidden).toBe(false);
    expect(panel?.classList.contains('agy-omni-panel-fallback')).toBe(true);
    expect(invoke).toHaveBeenCalledWith('omni:engine-status');
  });

  it('switches across Gemini Accounts, Custom Providers, Routing & Subagents, and Gateway & Security sub-tabs', async () => {
    const { invoke } = mountPreloadWithDom(SETTINGS_MODAL_WITH_SIDEBAR);
    await flushMicrotasks();

    (document.getElementById('agy-omni-nav-item') as HTMLButtonElement).click();
    await flushMicrotasks(8);
    const panel = document.getElementById('agy-omni-system-panel')!;

    // 2. Gemini Accounts
    panel.querySelector<HTMLButtonElement>('[data-omni-tab="accounts"]')!.click();
    await flushMicrotasks(10);
    expect(invoke).toHaveBeenCalledWith('omni:accounts-list');
    expect(panel.textContent).toContain('Primary Pro');
    expect(panel.textContent).toContain('Cooldown 45s');
    // Provider badge + normalized tier badge on the account header row
    const accHeadRow = panel.querySelector('.agy-omni-acc-head-row')!;
    const accHeadBadges = accHeadRow.querySelectorAll('.agy-pool-badge');
    expect(accHeadBadges).toHaveLength(2);
    expect(accHeadBadges[0].textContent).toBe('GEMINI');
    expect(accHeadBadges[1].textContent).toBe('Pro');

    const accBtn = (label: string) =>
      Array.from(panel.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === label)!;
    accBtn('Login via Browser').click();
    await flushMicrotasks(4);
    accBtn('Lanjut Login Browser').click();
    await flushMicrotasks(8);
    expect(invoke).toHaveBeenCalledWith('omni:accounts-login', { provider: 'gemini', new_account: true });

    accBtn('Re-login').click();
    await flushMicrotasks(8);
    expect(invoke).toHaveBeenCalledWith('omni:accounts-login', { account_id: 'acc-1', provider: 'gemini' });

    accBtn('Verify All').click();
    await flushMicrotasks(8);
    expect(invoke).toHaveBeenCalledWith('omni:accounts-verify-all');

    accBtn('Disable').click();
    await flushMicrotasks(8);
    expect(invoke).toHaveBeenCalledWith('omni:accounts-patch', { id: 'acc-1', enabled: false });

    const concInput = panel.querySelector<HTMLInputElement>('input[type="number"]')!;
    concInput.value = '5';
    concInput.dispatchEvent(new Event('change', { bubbles: true }));
    await flushMicrotasks(6);
    expect(invoke).toHaveBeenCalledWith('omni:accounts-patch', { id: 'acc-1', max_concurrency: 5 });

    accBtn('Sync').click();
    await flushMicrotasks(8);
    expect(invoke).toHaveBeenCalledWith('omni:accounts-sync', { id: 'acc-1' });

    accBtn('Clear Cooldown').click();
    await flushMicrotasks(8);
    expect(invoke).toHaveBeenCalledWith('omni:accounts-clear-cooldown', { id: 'acc-1' });

    // Add Cookie modal
    accBtn('Add Cookie').click();
    await flushMicrotasks(4);
    const psid = document.getElementById('agy-omni-cookie-1psid') as HTMLInputElement;
    psid.value = 'psid-test-value';
    const addCookieSubmit = Array.from(document.querySelectorAll<HTMLButtonElement>('#agy-modal-overlay button')).find(
      (b) => b.textContent === 'Add Account',
    )!;
    addCookieSubmit.click();
    await flushMicrotasks(8);
    expect(invoke).toHaveBeenCalledWith(
      'omni:accounts-add-cookie',
      expect.objectContaining({
        secure_1psid: 'psid-test-value',
        raw: '__Secure-1PSID=psid-test-value',
        cookie: '__Secure-1PSID=psid-test-value',
      }),
    );

    accBtn('Delete').click();
    await flushMicrotasks(8);
    expect(invoke).toHaveBeenCalledWith('omni:accounts-delete', { id: 'acc-1' });

    // 3. Custom Providers (BYOK)
    panel.querySelector<HTMLButtonElement>('[data-omni-tab="providers"]')!.click();
    await flushMicrotasks(10);
    expect(invoke).toHaveBeenCalledWith('omni:providers-list');
    expect(panel.textContent).toContain('OpenRouter');

    accBtn('Add Provider').click();
    await flushMicrotasks(4);
    (document.getElementById('agy-omni-prov-name') as HTMLInputElement).value = 'DeepSeek';
    (document.getElementById('agy-omni-prov-url') as HTMLInputElement).value = 'https://api.deepseek.com/v1';
    (document.getElementById('agy-omni-prov-key') as HTMLInputElement).value = 'env:DEEPSEEK_API_KEY';
    accBtn('Scan Models from API Key').click();
    await flushMicrotasks(8);
    expect(invoke).toHaveBeenCalledWith(
      'omni:providers-scan',
      expect.objectContaining({ base_url: 'https://api.deepseek.com/v1', api_key: 'env:DEEPSEEK_API_KEY' }),
    );
    expect(panel.textContent).toContain('anthropic/claude-sonnet-4');

    accBtn('Save Provider').click();
    await flushMicrotasks(8);
    expect(invoke).toHaveBeenCalledWith(
      'omni:providers-upsert',
      expect.objectContaining({
        name: 'DeepSeek',
        base_url: 'https://api.deepseek.com/v1',
        api_key: 'env:DEEPSEEK_API_KEY',
        models: ['anthropic/claude-sonnet-4', 'openai/gpt-5'],
      }),
    );

    accBtn('Delete').click();
    await flushMicrotasks(8);
    expect(invoke).toHaveBeenCalledWith('omni:providers-delete', { id: 'prov-1' });

    // 4. Routing & Subagents
    panel.querySelector<HTMLButtonElement>('[data-omni-tab="routing"]')!.click();
    await flushMicrotasks(10);
    expect(invoke).toHaveBeenCalledWith('omni:routing-get');
    expect((document.getElementById('agy-omni-hybrid-cursor') as HTMLInputElement).checked).toBe(true);
    (document.getElementById('agy-omni-hybrid-cursor') as HTMLInputElement).checked = false;
    accBtn('Save Routing').click();
    await flushMicrotasks(8);
    expect(invoke).toHaveBeenCalledWith(
      'omni:routing-save',
      expect.objectContaining({
        subagentTypeMap: { '*': 'models/omniswarm-helium-task', browser: 'inherit' },
        subagentTierMap: { flash: 'models/omniswarm-helium-task' },
        nativeOverflowModel: 'models/omniswarm-helium-task',
        omniHybridCursor: false,
        routing_strategy: 'least_used',
      }),
    );

    // 5. Gateway & Security
    panel.querySelector<HTMLButtonElement>('[data-omni-tab="security"]')!.click();
    await flushMicrotasks(10);
    expect(invoke).toHaveBeenCalledWith('omni:security-status');
    expect(panel.textContent).toContain('127.0.0.1:8765');
    expect(panel.textContent).toContain('Google ToS Risk & Mitigation Notice');

    accBtn('Copy').click();
    await flushMicrotasks(8);
    expect(invoke).toHaveBeenCalledWith('omni:security-copy-token', { kind: 'gateway' });

    accBtn('Rotate MCP Token').click();
    await flushMicrotasks(8);
    expect(invoke).toHaveBeenCalledWith('omni:security-rotate-mcp-token', {});
  });

  it('integrates cleanly with native Antigravity 2.43 settings-sidebar and settings-main-scroller without auto-opening', async () => {
    mountPreloadWithDom(`
      <div role="dialog" aria-modal="true" class="agy-dialog settings-modal-container">
        <div class="flex h-full w-full">
          <div class="h-full w-full flex flex-col bg-sidebar" data-testid="settings-sidebar">
            <div class="flex-1 flex flex-col gap-1 pb-3 overflow-y-auto pt-3">
              <div class="px-4 pt-1 pb-0.5"><h2>General</h2></div>
              <div class="flex flex-col gap-0.5">
                <div class="relative group/nav-item mx-2">
                  <button type="button" data-testid="settings-nav-item-General" aria-current="page" class="bg-sidebar-secondary"><span>General</span></button>
                </div>
                <div class="relative group/nav-item mx-2">
                  <button type="button" data-testid="settings-nav-item-Models"><span>Models</span></button>
                </div>
              </div>
              <div class="flex-1"></div>
              <div class="relative group/nav-item mx-2">
                <button type="button" data-testid="settings-nav-item-Provide Feedback"><span>Provide Feedback</span></button>
              </div>
            </div>
          </div>
          <div data-testid="settings-main-scroller" class="flex w-full h-full overflow-auto min-h-0">
            <div class="grow w-full">
              <div id="native-general-screen" style="display: block;"><h1>General Settings</h1></div>
              <div id="native-models-screen" style="display: none;"><h1>Models</h1></div>
            </div>
          </div>
        </div>
      </div>
    `);
    await flushMicrotasks(6);

    const sidebar = document.querySelector('[data-testid="settings-sidebar"]')!;
    const scrollerGrow = document.querySelector('[data-testid="settings-main-scroller"] > div.grow')!;
    const navSection = sidebar.querySelector('#agy-omni-nav-section');
    const navItem = sidebar.querySelector<HTMLButtonElement>('#agy-omni-nav-item');
    const panel = scrollerGrow.querySelector<HTMLElement>('#agy-omni-system-panel');
    const generalScreen = document.getElementById('native-general-screen')!;
    const generalBtn = sidebar.querySelector<HTMLButtonElement>('[data-testid="settings-nav-item-General"]')!;

    expect(navSection).toBeTruthy();
    expect(navItem).toBeTruthy();
    expect(panel).toBeTruthy();
    // Must NOT auto-open on initial Settings open
    expect(panel?.hidden).toBe(true);
    expect(generalScreen.hidden).toBe(false);
    expect(generalScreen.dataset.agyOmniHidden).toBeUndefined();

    // Clicking Omni System switches right-hand pane exclusively to Omni System
    navItem!.click();
    await flushMicrotasks(8);
    expect(panel?.hidden).toBe(false);
    expect(navItem?.dataset.active).toBe('true');
    expect(generalScreen.hidden).toBe(true);
    expect(generalScreen.dataset.agyOmniHidden).toBe('1');
    expect(generalBtn.dataset.agyOmniDimmed).toBe('1');

    // Clicking a native sidebar button restores native screen and hides Omni System
    generalBtn.click();
    await flushMicrotasks(4);
    expect(panel?.hidden).toBe(true);
    expect(navItem?.dataset.active).toBe('false');
    expect(generalScreen.hidden).toBe(false);
    expect(generalScreen.dataset.agyOmniHidden).toBeUndefined();
    expect(generalBtn.dataset.agyOmniDimmed).toBeUndefined();
  });

  it('shortens long Gemini account names and renders strictly 1 normalized tier badge (Free/Plus/Pro/Ultra) on the right', async () => {
    mountPreloadWithDom(SETTINGS_MODAL_WITH_SIDEBAR, (channel) => {
      if (channel === 'omni:accounts-list') {
        return {
          ok: true,
          accounts: [
            {
              id: 'acc-long-pro',
              label: 'Very Long Personal Google Gemini Account Label (#a174)',
              tier: 'pro',
              realtime_quota: { subscription_tier: 'TIER1' },
              status: 'active',
              enabled: true,
            },
            {
              id: 'acc-plus',
              label: 'Native Plus (#19cb)',
              tier: 'plus',
              realtime_quota: { subscription_tier: 'TIER1' },
              status: 'active',
              enabled: true,
            },
            {
              id: 'acc-ultra',
              label: 'Ultra Account',
              tier: 'ultra',
              realtime_quota: { subscription_tier: 'TIER2' },
              status: 'active',
              enabled: true,
            },
            {
              id: 'acc-free',
              label: 'Starter Account',
              tier: 'free',
              status: 'active',
              enabled: true,
            },
          ],
        };
      }
      return defaultInvokeHandler(channel);
    });
    await flushMicrotasks();

    (document.getElementById('agy-omni-nav-item') as HTMLButtonElement).click();
    await flushMicrotasks(8);
    const panel = document.getElementById('agy-omni-system-panel')!;
    panel.querySelector<HTMLButtonElement>('[data-omni-tab="accounts"]')!.click();
    await flushMicrotasks(10);

    const heads = Array.from(panel.querySelectorAll('.agy-omni-acc-head-row'));
    expect(heads).toHaveLength(4);

    const firstName = heads[0].querySelector('.agy-omni-acc-name') as HTMLElement;
    expect(firstName.textContent?.endsWith('…')).toBe(true);
    expect(firstName.title).toBe('Very Long Personal Google Gemini Account Label (#a174)');

    const tierTexts = heads.map((h) => {
      const badges = h.querySelectorAll('.agy-pool-badge');
      expect(badges).toHaveLength(2);
      expect(badges[0].textContent).toBe('GEMINI');
      return badges[1].textContent;
    });
    expect(tierTexts).toEqual(['Pro', 'Plus', 'Ultra', 'Free']);
  });

  it('renders Load Safeguard controls, displays overload alert banner, and saves profile settings', async () => {
    const { invoke } = mountPreloadWithDom(SETTINGS_MODAL_WITH_SIDEBAR, (channel, payload) => {
      if (channel === 'omni:load-status') {
        return {
          ok: true,
          level: 'critical',
          alerts: ['High burst rate: 11/10 requests in the last 1 min exceeds normal load threshold.'],
          inFlight: 2,
          queued: 1,
          lastMinuteCount: 11,
          lastHourCount: 42,
          throttledCount: 3,
          blockedCount: 0,
          settings: {
            enabled: true,
            profile: 'normal',
            maxConcurrent: 2,
            minIntervalMs: 1500,
            alertPerMinute: 10,
            alertPerHour: 80,
            blockOnAlert: false,
          },
        };
      }
      if (channel === 'omni:security-status') {
        return {
          ok: true,
          ports: { gateway: 8081, admin: 8768, mcp: 8767 },
          tokens: { gateway: 'omni_gw_••••1234', admin: 'omni_ad_••••5678', mcp: 'omni_mc_••••9999' },
          mcp_hardening: { exposure_mode: 'loopback_only' },
          loadSafeguard: {
            level: 'critical',
            alerts: ['High burst rate: 11/10 requests in the last 1 min exceeds normal load threshold.'],
            inFlight: 2,
            queued: 1,
            lastMinuteCount: 11,
            lastHourCount: 42,
            throttledCount: 3,
            blockedCount: 0,
            settings: {
              enabled: true,
              profile: 'normal',
              unlocked: false,
              maxConcurrent: 2,
              minIntervalMs: 1500,
              alertPerMinute: 10,
              alertPerHour: 80,
              blockOnAlert: false,
            },
          },
        };
      }
      return defaultInvokeHandler(channel, payload);
    });
    await flushMicrotasks();

    (document.getElementById('agy-omni-nav-item') as HTMLButtonElement).click();
    await flushMicrotasks(8);
    const panel = document.getElementById('agy-omni-system-panel')!;

    // Global overload alert banner is visible immediately
    const globalBanner = document.getElementById('agy-omni-global-load-alert') as HTMLElement;
    expect(globalBanner.hidden).toBe(false);
    expect(globalBanner.dataset.level).toBe('critical');
    expect(globalBanner.textContent).toContain('High burst rate');

    // Switch to Gateway & Security tab
    panel.querySelector<HTMLButtonElement>('[data-omni-tab="security"]')!.click();
    await flushMicrotasks(10);

    const card = document.getElementById('agy-omni-load-safeguard-card') as HTMLElement;
    expect(card).toBeTruthy();
    expect(card.textContent).toContain('Overload Alert');
    expect(card.textContent).toContain('Safe Lock');

    // Locked by default: numeric overrides and disable toggle are disabled until confirmed unlock
    expect((document.getElementById('agy-omni-load-enabled') as HTMLInputElement).disabled).toBe(true);
    expect((document.getElementById('agy-omni-load-max-concurrent') as HTMLInputElement).disabled).toBe(true);

    // Click Unlock Safeguard -> reveals inline confirmation panel -> Confirm Unlock
    const confirmBox = document.getElementById('agy-omni-load-unlock-confirm') as HTMLElement;
    expect(confirmBox.hidden).toBe(true);
    (document.getElementById('agy-omni-load-unlock-btn') as HTMLButtonElement).click();
    expect(confirmBox.hidden).toBe(false);
    (document.getElementById('agy-omni-load-confirm-unlock') as HTMLButtonElement).click();
    await flushMicrotasks(8);
    expect(invoke).toHaveBeenCalledWith(
      'omni:routing-save',
      expect.objectContaining({
        omniLoadSafeguard: expect.objectContaining({ unlocked: true }),
      }),
    );

    // Change profile to conservative on the reloaded card and save
    const reloadedCard = document.getElementById('agy-omni-load-safeguard-card') as HTMLElement;
    const profileSel = document.getElementById('agy-omni-load-profile') as HTMLSelectElement;
    profileSel.value = 'conservative';
    profileSel.dispatchEvent(new Event('change'));
    expect((document.getElementById('agy-omni-load-max-concurrent') as HTMLInputElement).value).toBe('1');
    expect((document.getElementById('agy-omni-load-min-interval') as HTMLInputElement).value).toBe('4000');

    const saveBtn = Array.from(reloadedCard.querySelectorAll('button')).find((b) => b.textContent === 'Save Safeguard')!;
    saveBtn.click();
    await flushMicrotasks(8);

    expect(invoke).toHaveBeenCalledWith(
      'omni:routing-save',
      expect.objectContaining({
        omniLoadSafeguard: expect.objectContaining({
          enabled: true,
          profile: 'conservative',
          maxConcurrent: 1,
          minIntervalMs: 4000,
          alertPerMinute: 5,
          alertPerHour: 35,
        }),
      }),
    );
  });

  it('keeps Overview quota list scrollable with many accounts and restores native container on tab switch', async () => {
    const manyAccounts = Array.from({ length: 12 }, (_, idx) => ({
      id: `acc-${idx + 1}`,
      label: `Account ${idx + 1}`,
      provider: idx % 4 === 0 ? 'muse' : idx % 4 === 1 ? 'openai' : idx % 4 === 2 ? 'claude' : 'gemini',
      tier: idx % 4 === 0 ? 'muse' : 'Pro',
      realtime_quota: {
        subscription_tier: idx % 4 === 0 ? 'MUSE' : 'Pro',
        five_hourly_pct: (idx * 7) % 100,
        weekly_pct: (idx * 5) % 100,
        five_hourly_remaining: `${100 - ((idx * 7) % 100)}%`,
        weekly_remaining: `${100 - ((idx * 5) % 100)}%`,
        synced_at: Math.floor(Date.now() / 1000),
      },
    }));

    mountPreloadWithDom(
      `
      <div role="dialog" aria-modal="true" class="agy-dialog settings-modal-container">
        <div class="flex h-full w-full">
          <div class="h-full w-full flex flex-col bg-sidebar" data-testid="settings-sidebar">
            <div class="flex-1 flex flex-col gap-1 pb-3 overflow-y-auto pt-3">
              <button type="button" data-testid="settings-nav-item-General" aria-current="page"><span>General</span></button>
            </div>
          </div>
          <div data-testid="settings-main-scroller" class="flex w-full h-full overflow-hidden min-h-0">
            <div class="grow w-full overflow-hidden">
              <div id="native-general-screen"><h1>General Settings</h1></div>
            </div>
          </div>
        </div>
      </div>
    `,
      (channel, payload) => {
        if (channel === 'omni:quota-get' || channel === 'storage:get-omniswarm-quota') {
          return { ok: true, synced_at: Math.floor(Date.now() / 1000), accounts: manyAccounts };
        }
        return defaultInvokeHandler(channel, payload as Record<string, unknown> | undefined);
      },
    );
    await flushMicrotasks(8);

    const scroller = document.querySelector<HTMLElement>('[data-testid="settings-main-scroller"]')!;
    const grow = scroller.querySelector<HTMLElement>('.grow')!;
    expect(scroller.dataset.agyOmniScrollHost).toBeUndefined();

    // Open Omni System (Overview & Engine is default first tab)
    document.getElementById('agy-omni-nav-item')!.click();
    await flushMicrotasks(12);

    const panel = document.getElementById('agy-omni-system-panel')!;
    expect(panel.hidden).toBe(false);
    expect(scroller.dataset.agyOmniScrollHost).toBe('1');
    expect(grow.dataset.agyOmniScrollHost).toBe('1');
    expect(panel.querySelectorAll('.agy-omni-quota-acc')).toHaveLength(12);
    expect(panel.querySelector('.agy-omni-quota-list')).toBeTruthy();
    const styleText = document.getElementById('agy-manager-style')?.textContent || '';
    expect(styleText).toContain('[data-agy-omni-scroll-host="1"]{overflow-y:auto!important');

    // Switching back to native tab cleans up scroll host attributes
    document.querySelector<HTMLButtonElement>('[data-testid="settings-nav-item-General"]')!.click();
    expect(panel.hidden).toBe(true);
    expect(scroller.dataset.agyOmniScrollHost).toBeUndefined();
    expect(grow.dataset.agyOmniScrollHost).toBeUndefined();
  });
});
