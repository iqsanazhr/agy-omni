/** Custom-model UI, appended to the vendor preload. Sandboxed preloads require Electron only. */
import { ipcRenderer } from 'electron';

interface CustomModelEntry {
  name: string;
  displayName?: string;
  description?: string;
  provider: string;
  apiKey: string;
  apiUrl: string;
  externalModelName: string;
  apiFormat?: string;
  enabled?: boolean;
  nativeRoles?: ('orchestrator' | 'executor')[];
  allowUnauthorized?: boolean;
  encrypted?: boolean;
  [key: string]: unknown;
}
interface ProviderPreset {
  id: string;
  label: string;
  defaultUrl: string;
  apiFormat: string;
  keyRequired: boolean;
}
interface ModelChoice {
  id: string;
  displayName?: string;
  contextWindow?: number;
  maxOutputTokens?: number;
  supportsVision?: boolean;
  supportsThinking?: boolean;
}
interface ActionResult {
  success: boolean;
  error?: string;
  message?: string;
  count?: number;
  status?: number;
}
interface DiscoveryResult extends ActionResult {
  models?: ModelChoice[];
}
interface DiagnosticsSnapshot extends ActionResult {
  active: number;
  summary: Record<string, number>;
  recentModels: string[];
  requests: {
    model: string;
    provider: string;
    timestamp: number;
    outcome: string;
    status?: number;
    latencyMs: number;
    stream: boolean;
    kind: string;
    inputTokens?: number;
    outputTokens?: number;
    cachedTokens?: number;
    overflowFrom?: string;
    requestedModel?: string;
    route?: string;
  }[];
}
interface GatewayConfig {
  url: string;
  token: string;
  dashboardUrl: string;
}
interface GoogleAccountEntry {
  id: string;
  label?: string;
  email?: string;
  refreshToken?: string;
  accessToken?: string;
  expiresAt?: number;
  clientId?: string;
  clientSecret?: string;
  project?: string;
  authMode?: 'custom' | 'antigravity';
  cloudCodeEndpoint?: string;
  enabled?: boolean;
}
interface QuotaBucket {
  id: string;
  displayName?: string;
  groupName?: string;
  remainingFraction?: number;
  resetTime?: string;
}
interface AccountQuota {
  buckets: QuotaBucket[];
  groups?: { name?: string; displayName?: string; buckets?: QuotaBucket[] }[];
  planTier?: string;
  email?: string;
}
interface OmniSwarmRealtimeQuota {
  five_hourly_pct?: number;
  five_hourly_remaining?: string;
  five_hourly_resets_at?: string;
  weekly_pct?: number;
  weekly_remaining?: string;
  weekly_resets_at?: string;
  subscription_tier?: string;
  synced_at?: number;
  error?: string;
}
interface OmniSwarmQuotaAccount {
  id: string;
  provider?: string;
  label?: string;
  tier?: string;
  enabled?: boolean;
  fresh?: boolean;
  cooldown_remaining_secs?: number;
  realtime_quota?: OmniSwarmRealtimeQuota | null;
}
interface OmniSwarmQuotaSnapshot {
  ok: boolean;
  endpoint?: string;
  synced_at?: number;
  checked_at?: number;
  error?: string;
  accounts?: OmniSwarmQuotaAccount[];
}
const OMNISWARM_LOGO_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAnaSURBVFhHpVfbkxx1GZ0ny3f+BMs/wTdf1BdFSiyFUqAUFaoogiggESyUwkqERJIYSIgipAPkQu7ZJWY3m71nJ3vJ7s59pmem79fp60xPz0zP7I1j/X7dk42xfLKrTs1ta8853/f1d36dSj1wtdvthzY2tp+M+htHO70BE/YiJuxETNDpMU2CsMM0gw7jJ3CbIeP6IeP4AWMRuAFjuk3GcHxGs3xG1iyGkzWmyEkHarL2fQBfeZDz3rW5vf2bnZ0dA//H9WWCHQDbALYAbOwAnf421IYH2XRKzXbvBw9yp7a2dk4M/8nGxib6g01E/QF60QDdXh+dXh/t7gCtTh/NsBej3YXb6sBtduA027C9AJYXoOE20XCaMC0fesOD3vDRsOPPRITth7CbwZ575P3NzV8T4u3tbWxsDNAfbOwK6A1i8t4AQbePVidCs9OD0+rA9kJ4LUIewvHbsP0AltuiAkynCSMRoJkuVMOhr4puQ5ANWG6AMIy+mdLb7Yc2t7Z8ImCwMcBgIyEfJO6jPsKoj6BLBBDyCGGvj0zNxtiyDNcL4HhtKoC4JwIoue1DtxJy04Fi2JB1C7JmgZN1aJZPfkunulH0s5icEO86J+hGA0re7hEBsftWO4Lf6mEuo2NkUUOp1oBpN+PyuwEaTot+pu5NjzonIOSS1oComvR9keUhqQ2kutHgGBEQ9TcSDBBR5wPqdJe8j2ab9L4PxepgbEXD6TkVY0sqFKMJi4ggfR6S31d6UnbinBCKsgFFs5Av12DYTaTCTu8TIoCUe4j7nbcScq8bwQ676GxuY2LNxZW0geM3eJy4VAGvdqAZ8ZCZDQ9Gw6Nl/y/3igFe0qmYXKlG25Lq9CKGCujF/e4Q4mHZietuHy4h70SwOgNoQR/vnGExsqTj0HUBb364huklE6oeQDdb0E0fukGc2//pXDHp8HGiBllrIFuq0nakOp1YACl3GA2SaSe3Gxm4XXIjHMDd2MFnEwIOn85hPmfjpQ/KePtfIi4vSqjXA6haAFVvQdE9KJpNSz0kJ6Un7okA8l2mwEJQqIAeFUD6PAQlD3twOqTsEcxwAKu3jdtKiH2Xa1gpurh0u4GnD5Tw6mkJe69w+PSSCEPtQtcCKGoTsupCUi1IiXNB1un010SVClovVCAoBp0BKoBOOHUdk7vtHuywB6+3CTuKyQ+v2VgSQwhKF4fHTTz1voCfH5bw2IkaHn5hAieZInS5C8sIIcs+BIXc8yZ4UnpZR1XWUBUU6pwKkA2kgjAWsLvdemiTez0aoBltoSCHOH61iqPjPNaUELYzwI1sgJe/sPCLT0z8aL+MJw5KeOzVNTz203ns3y9gaclGQw+hqk1Iqg1eMVCXdFQFFRVepsTr+QoVliLBQgR4QZeu1iDogddaWKx5uDxdx5EzOVyclJDlW1jlQ1xcC/DGpIvnR30893kTT7/fwJN/kvGr1wTseZnDK7/j8fu38jh3UQBXslEomKjysYAKp6BclylxJs/GFRgK8IMO3dFX52RcmpHBjIk4fUPEpXEJn43LOHJDxeujOvZcs7FnxMeL19r47YUQez9r4fUPHLxxwMC+gyoOHBFx9ISBj08aOHdexYXLKq58oWC1IKLMySjVJHCSngyhgRSJVCLAbcX7PJ0zcG6shr99XsErRzJ45s+reO5YEY8frOLR/QJ+cljHMyddvHiuhT9eDHHkcgfMtRDnr7Zw9YaLSzcsMGd0jI1ZWM34WFw38cUEi7mlMrIVAYWqSKuRKSYCSJ4TATRMvACG5WG1rGIqa+LcgonXT1bw0mURj/9VwXdfVfG912T88E0ZL/7Dwbvn27g4GSGdiZDPdbA43cJHJ0S8d4jD3E0T2TUbK6siZtJFzN4pYrXAI8eKqIpaXAHSAscPGZLdNEicFl2hnGojW2tgkbUxUXBwbFLFE/vK+Majq/j+H6p45DUOe97WcPxsC7fSXYhSF3w1BLvu49aIhZmxBqYmJNycqmFqoYLbKxUs52pYL/PIVARUhVgAHUJyiiEHB5JgFEmKiYaHsuxguWphKm+DuaXjx8/P49u/nMdTf+Hx7BsiPjzlYDndRD4TQrQiLC34GB/VMD7GYWa+jvRKHcvZOtYIMStScgJWUOMWyCYR0GTIqYUEyP0ZrpoeBNNHVfOQETzcZj2cmjZw5GwVB86qePYtHh+d0jExauDKlQZmZ32MXlUwMylieUnCakZCpighw0rIViVkWZHOQKbMg+UVZOkMEAFuk9n6EsnJxaMROsxw0XDAGx4qiYg062N01sTfmQr2vsfj+Ccq3jlYxoefahgZVTE1KeLuiopcTkO+qCDLysjW7icfClCRKyYtMB2fIWc2QhojSTHdhqRb4HULdc1GWXGRE1yssG0cOpbB3n05HD/TwKGPBZy9puL6eB3pJQGZrIp8SUGOlZGrybF7WnoemTJHBZCFlCtVYwGG4zKDbdyLThKRFEmECpoJTjVRUyxUJBs1pY3ZtIWj/yyCuW7h4nQDV8Z5TM1XsZIRkSvJyLFK7DwpfUweI1vhURO1XQGK4TCDLdDoHBKTuByeXkif4lVqoCo1UBVscEILF0bquDpjYfyOietTFSzcrWOtKCJ7X88zFfFe2bMJeY4VKHGWhpGJFCdqTLQJGp/D7L4/v0mK8bKOOkkySQcrmqhJNi6MVDFyU8NkWsLUQhkrOS4ZOCIiIU6GLnYuIF8V6SYU1QburufpQSWVK9dPdfpbcXaT3E5cE3Ka34RY0VAjSSZqYAUNrGRgfpnHlesFjE/nsbDKYq0iUPKYdAjSc446z7MCypyCmqDR6t5eukuPb6mVbOldy+/QoYsdx8QEdVlDTSJQURVVev9WOBVFTqUu51dKmFksYjlfw3pyj++Sx0NH129NRIWTaRiRHZMrV3H7zl04foiUIOuPkN08PKlwgoa6oNKDA8luApaXUeFJkiko1mQUkltrtcjhbr6GtSJxulvuYc+J62JNpAlY5VVoDRecqGJqNo1CqU6GfiMF4KtsXeRIb8o1Me69YtLEqotaIkSj9y4RUeJkFOtEhIx8VaIg+50gT18F+kpEkr8nEy9pFvSGi3KVx62ZBdxZXoffjtCw/Ev0ycjx2w9rDQ+ruTIWV3NYL7AoVDiUqgJF8T4U2ATk/QOfye8l6likBw9aubpIt97cnRXcnJ7H4t0MrYTlBkHQ73/t3uOZ3nBfMCz/S+J+cSWD2fQypucXMTV7B5OzadyiWKAObs2k4+9mEsymMTkXf0cwNUdwJ0Ea07cXqetihYMf9OA1u77ltr5zj3x4NdzWtxw/nFEMe8f22nRKdbqW4weM/wUlefjY3SXD9w5IZcnTEhk40/Z7Xqt73nHaXx9y/huJqsYnzydK6wAAAABJRU5ErkJggg==';
const isOmniSwarmLabel = (text: string) => /omniswarm/i.test(text);
const isChatGptLabel = (text: string) =>
  /\b(?:gpt(?:[- ]?\d|\b)|chatgpt|openai|codex)\b/i.test(text);
const isMuseLabel = (text: string) =>
  /\b(?:muse(?:[- ]?\d|\b)|meta[- ]?hatch|atlas)\b/i.test(text);
const isClaudeLabel = (text: string) =>
  /\b(?:claude|sonnet(?:[- ]?\d|\b)|opus(?:[- ]?\d|\b)|haiku(?:[- ]?\d|\b)|fable(?:[- ]?\d|\b))\b/i.test(text);
const GEMINI_LOGO_PATH_D =
  'M12 1.5c.8 6.2 4.3 9.7 10.5 10.5-6.2.8-9.7 4.3-10.5 10.5-.8-6.2-4.3-9.7-10.5-10.5 6.2-.8 9.7-4.3 10.5-10.5z';
const MUSE_LOGO_PATH_D =
  'M9.5 2.5L11.4 8l5.5 1.9L11.4 11.8 9.5 17.3 7.6 11.8 2.1 9.9 7.6 8 9.5 2.5zM18.5 13l1 3 3 1-3 1-1 3-1-3-3-1 3-1 1-3z';
const CLAUDE_LOGO_PATH_D =
  'M12 1.75c.55 0 1 .45 1 1v5.9l4.17-4.17a1 1 0 1 1 1.42 1.42L14.41 10.07l5.64-1.51a1 1 0 1 1 .52 1.93L14.93 12l5.64 1.51a1 1 0 0 1-.52 1.93l-5.64-1.51 4.18 4.17a1 1 0 0 1-1.42 1.42L13 15.35v5.9a1 1 0 1 1-2 0v-5.9l-4.17 4.17a1 1 0 1 1-1.42-1.42l4.18-4.17-5.64 1.51a1 1 0 1 1-.52-1.93L9.07 12l-5.64-1.51a1 1 0 0 1 .52-1.93l5.64 1.51L5.41 5.9a1 1 0 0 1 1.42-1.42L11 8.65v-5.9c0-.55.45-1 1-1z';
function createGeminiLogo(size = 15): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', '#2563EB');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'agy-gemini-logo');
  svg.style.width = `${size}px`;
  svg.style.height = `${size}px`;
  svg.style.display = 'inline-block';
  svg.style.flexShrink = '0';
  svg.style.marginRight = '6px';
  svg.style.verticalAlign = 'middle';
  svg.dataset.agyGeminiLogo = '1';
  const pathEl = document.createElementNS(ns, 'path');
  pathEl.setAttribute('d', GEMINI_LOGO_PATH_D);
  svg.appendChild(pathEl);
  return svg;
}
function createMuseLogo(size = 15): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', '#7C3AED');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'agy-muse-logo');
  svg.style.width = `${size}px`;
  svg.style.height = `${size}px`;
  svg.style.display = 'inline-block';
  svg.style.flexShrink = '0';
  svg.style.marginRight = '6px';
  svg.style.verticalAlign = 'middle';
  svg.dataset.agyMuseLogo = '1';
  const pathEl = document.createElementNS(ns, 'path');
  pathEl.setAttribute('d', MUSE_LOGO_PATH_D);
  svg.appendChild(pathEl);
  return svg;
}
function createClaudeLogo(size = 15): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', '#D97757');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'agy-claude-logo');
  svg.style.width = `${size}px`;
  svg.style.height = `${size}px`;
  svg.style.display = 'inline-block';
  svg.style.flexShrink = '0';
  svg.style.marginRight = '6px';
  svg.style.verticalAlign = 'middle';
  svg.dataset.agyClaudeLogo = '1';
  const pathEl = document.createElementNS(ns, 'path');
  pathEl.setAttribute('d', CLAUDE_LOGO_PATH_D);
  svg.appendChild(pathEl);
  return svg;
}
const CHATGPT_LOGO_PATH_D =
  'M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.493zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.896zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z';
function createChatGptLogo(size = 15): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'currentColor');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'agy-chatgpt-logo');
  svg.style.width = `${size}px`;
  svg.style.height = `${size}px`;
  svg.style.display = 'inline-block';
  svg.style.flexShrink = '0';
  svg.style.marginRight = '6px';
  svg.style.verticalAlign = 'middle';
  svg.dataset.agyChatgptLogo = '1';
  const pathEl = document.createElementNS(ns, 'path');
  pathEl.setAttribute('d', CHATGPT_LOGO_PATH_D);
  svg.appendChild(pathEl);
  return svg;
}
const isOmniSwarmModel = (model: CustomModelEntry) => {
  if (isOmniSwarmLabel(`${model.name || ''} ${model.displayName || ''} ${model.description || ''}`)) return true;
  try {
    const u = new URL(model.apiUrl || '');
    return ['127.0.0.1', 'localhost'].includes(u.hostname) && u.port === '8081';
  } catch {
    return false;
  }
};
function createOmniSwarmLogo(size = 16): HTMLImageElement {
  const img = document.createElement('img');
  img.className = 'agy-omni-logo';
  img.src = OMNISWARM_LOGO_URL;
  img.alt = 'OmniSwarm';
  img.width = size;
  img.height = size;
  img.dataset.agyOmniLogo = '1';
  return img;
}
const storageAPI = {
  getCustomModels: (): Promise<CustomModelEntry[]> => ipcRenderer.invoke('storage:get-custom-models'),
  saveCustomModel: (model: CustomModelEntry): Promise<ActionResult> =>
    ipcRenderer.invoke('storage:save-custom-model', model),
  deleteCustomModel: (name: string): Promise<ActionResult> => ipcRenderer.invoke('storage:delete-custom-model', name),
  testModelConnection: (model: Partial<CustomModelEntry>): Promise<ActionResult> =>
    ipcRenderer.invoke('storage:test-model-connection', model),
  testModelGeneration: (model: Partial<CustomModelEntry>): Promise<ActionResult> =>
    ipcRenderer.invoke('storage:test-model-generation', model),
  getPresets: (): Promise<ProviderPreset[]> => ipcRenderer.invoke('storage:get-provider-presets'),
  discoverModels: (params: Partial<CustomModelEntry>): Promise<DiscoveryResult> =>
    ipcRenderer.invoke('storage:discover-models', params),
  getOfflineMode: (): Promise<{ ok?: boolean; offlineMode?: boolean; error?: string }> =>
    ipcRenderer.invoke('storage:get-offline-mode'),
  setOfflineMode: (offlineMode: boolean): Promise<{ ok?: boolean; offlineMode?: boolean; error?: string }> =>
    ipcRenderer.invoke('storage:set-offline-mode', { offlineMode }),
};
interface OmniEngineStatus {
  status?: 'stopped' | 'starting' | 'running' | 'reused' | 'error' | string;
  managed?: boolean;
  pid?: number | null;
  gatewayPort?: number;
  adminPort?: number;
  mcpPort?: number;
  dataDir?: string;
  binaryPath?: string;
  version?: string;
  error?: string;
  startedAt?: number;
  active_transport?: string;
  activeTransport?: string;
}
interface OmniGatewayStatus {
  ok?: boolean;
  gateway_port?: number;
  active_transport?: string;
  accounts_in_pool?: number;
  routing_strategy?: string;
  pinned_account_id?: string | null;
  stateful_sessions?: boolean;
  default_model?: string;
  error?: string;
}
interface OmniDoctorCheck {
  name?: string;
  id?: string;
  ok?: boolean;
  status?: string;
  message?: string;
  detail?: string;
}
interface OmniDoctorResult {
  ok?: boolean;
  success?: boolean;
  summary?: string;
  message?: string;
  error?: string;
  checks?: OmniDoctorCheck[];
}
interface OmniAccountItem {
  id: string;
  label?: string;
  email?: string;
  tier?: string;
  status?: string;
  enabled?: boolean;
  max_concurrency?: number;
  cooldown_remaining_secs?: number;
  last_error?: string | null;
  priority?: number;
  realtime_quota?: OmniSwarmRealtimeQuota | null;
}
interface OmniAccountsListResult {
  ok?: boolean;
  accounts?: OmniAccountItem[];
  routing_strategy?: string;
  pinned_account_id?: string | null;
  error?: string;
}
interface OmniCustomProvider {
  id?: string;
  name: string;
  base_url: string;
  api_key?: string;
  has_api_key?: boolean;
  api_key_masked?: string;
  wire_api?: string;
  enabled?: boolean;
  models?: string[];
  scanned_models?: string[];
}
interface OmniScannedModel {
  id: string;
  owned_by?: string;
}
interface OmniLoadSafeguardConfig {
  enabled: boolean;
  profile: 'conservative' | 'normal' | 'custom';
  maxConcurrent: number;
  minIntervalMs: number;
  alertPerMinute: number;
  alertPerHour: number;
  blockOnAlert: boolean;
  unlocked?: boolean;
}
interface OmniLoadStatusSnapshot {
  ok?: boolean;
  level?: 'ok' | 'warn' | 'critical';
  alerts?: string[];
  inFlight?: number;
  queued?: number;
  lastMinuteCount?: number;
  lastHourCount?: number;
  throttledCount?: number;
  blockedCount?: number;
  minuteUtilizationPct?: number;
  hourUtilizationPct?: number;
  settings?: OmniLoadSafeguardConfig;
  error?: string;
}
interface OmniRoutingConfig {
  ok?: boolean;
  subagentTypeMap?: Record<string, string>;
  subagentTierMap?: Record<string, string>;
  nativeOverflowModel?: string;
  omniHybridCursor?: boolean;
  omniLoadSafeguard?: OmniLoadSafeguardConfig;
  routing_strategy?: string;
  routingStrategy?: string;
  pinned_account_id?: string | null;
  settings?: {
    subagentTypeMap?: Record<string, string>;
    subagentTierMap?: Record<string, string>;
    nativeOverflowModel?: string;
    omniHybridCursor?: boolean;
    omniLoadSafeguard?: OmniLoadSafeguardConfig;
  };
  error?: string;
}
interface OmniMuseBridgeEvent {
  ts_ms?: number;
  kind?: string;
  call_id?: string;
  tool_name?: string;
  summary?: string;
  elapsed_ms?: number;
  used_sse?: boolean;
  heartbeats?: number;
  ok?: boolean;
}

interface OmniMuseAccountItem {
  id: string;
  label?: string;
  enabled?: boolean;
  paired?: boolean;
  paired_at?: number | null;
}

interface OmniMuseBridgeStatus {
  ok?: boolean;
  enabled?: boolean;
  state?: 'offline' | 'starting' | 'listening' | 'connected' | string;
  paired?: boolean;
  pairing_status?: 'unpaired' | 'pairing' | 'awaiting_handshake' | 'paired' | 'failed' | string;
  pairing_in_progress?: boolean;
  pairing_stage?: string;
  pairing_error?: string | null;
  pairing_completed_at?: number;
  muse_accounts?: OmniMuseAccountItem[];
  execution_mode?: 'native_ide_relay' | 'direct_progress' | string;
  transport?: 'cloudflare' | 'custom_url' | 'edge_wss' | 'ngrok' | 'tailscale' | string;
  custom_public_url?: string;
  edge_relay_url?: string;
  edge_public_url?: string;
  edge_connected?: boolean;
  edge_error?: string | null;
  heartbeat_ms?: number;
  allow_direct_write?: boolean;
  allow_direct_shell?: boolean;
  allow_direct_proxy?: boolean;
  batch_tool_enabled?: boolean;
  mcp_url?: string | null;
  pairing_prompt?: string | null;
  tunnel?: {
    active?: boolean;
    mode?: string;
    public_url?: string | null;
    cloudflared_available?: boolean;
    ngrok_available?: boolean;
    tailscale_available?: boolean;
    error?: string | null;
  };
  active_ide_tools_count?: number;
  active_ide_streams?: number;
  pending_calls?: { call_id?: string; tool_name?: string; waiting_ms?: number }[];
  total_calls?: number;
  last_muse_seen_epoch?: number;
  recent_events?: OmniMuseBridgeEvent[];
  error?: string;
}

interface OmniSecurityStatus {
  ok?: boolean;
  gatewayPort?: number;
  adminPort?: number;
  mcpPort?: number;
  ports?: { gateway?: number; admin?: number; mcp?: number };
  tokens?: { gateway?: string; admin?: string; mcp?: string };
  gatewayTokenMasked?: string;
  adminTokenMasked?: string;
  mcpTokenMasked?: string;
  fail2ban?: { tracked_count?: number; banned_count?: number };
  mcp_hardening?: { exposure_mode?: string };
  tunnel?: { active?: boolean; url?: string | null; status?: string };
  loadSafeguard?: OmniLoadStatusSnapshot;
  offlineMode?: boolean;
  blockAutoUpdate?: boolean;
  error?: string;
}
const omniAPI = {
  getEngineStatus: (): Promise<OmniEngineStatus> => ipcRenderer.invoke('omni:engine-status'),
  restartEngine: (): Promise<OmniEngineStatus & ActionResult> => ipcRenderer.invoke('omni:engine-restart'),
  runDoctor: (): Promise<OmniDoctorResult> => ipcRenderer.invoke('omni:engine-doctor'),
  getGatewayStatus: (): Promise<OmniGatewayStatus> => ipcRenderer.invoke('omni:gateway-status'),
  syncModels: (): Promise<Record<string, unknown>> => ipcRenderer.invoke('omni:models-sync'),
  getQuota: (refresh = false): Promise<OmniSwarmQuotaSnapshot> =>
    ipcRenderer.invoke('omni:quota-get', { refresh }),
  listAccounts: (): Promise<OmniAccountsListResult> => ipcRenderer.invoke('omni:accounts-list'),
  loginAccount: (payload: Record<string, unknown> = {}): Promise<Record<string, unknown>> =>
    ipcRenderer.invoke('omni:accounts-login', payload),
  addCookieAccount: (payload: Record<string, unknown>): Promise<Record<string, unknown>> =>
    ipcRenderer.invoke('omni:accounts-add-cookie', payload),
  patchAccount: (payload: Record<string, unknown>): Promise<Record<string, unknown>> =>
    ipcRenderer.invoke('omni:accounts-patch', payload),
  deleteAccount: (id: string): Promise<Record<string, unknown>> =>
    ipcRenderer.invoke('omni:accounts-delete', { id }),
  syncAccount: (id: string): Promise<Record<string, unknown>> =>
    ipcRenderer.invoke('omni:accounts-sync', { id }),
  clearCooldown: (id: string): Promise<Record<string, unknown>> =>
    ipcRenderer.invoke('omni:accounts-clear-cooldown', { id }),
  verifyAllAccounts: (): Promise<Record<string, unknown>> => ipcRenderer.invoke('omni:accounts-verify-all'),
  listProviders: (): Promise<{ ok?: boolean; providers?: OmniCustomProvider[]; error?: string }> =>
    ipcRenderer.invoke('omni:providers-list'),
  scanProviderModels: (
    payload: Record<string, unknown>,
  ): Promise<{ ok?: boolean; models?: (OmniScannedModel | string)[]; count?: number; error?: string }> =>
    ipcRenderer.invoke('omni:providers-scan', payload),
  upsertProvider: (payload: OmniCustomProvider): Promise<{ ok?: boolean; provider?: OmniCustomProvider; error?: string }> =>
    ipcRenderer.invoke('omni:providers-upsert', payload),
  deleteProvider: (id: string): Promise<{ ok?: boolean; error?: string }> =>
    ipcRenderer.invoke('omni:providers-delete', { id }),
  getRouting: (): Promise<OmniRoutingConfig> => ipcRenderer.invoke('omni:routing-get'),
  saveRouting: (payload: Record<string, unknown>): Promise<Record<string, unknown>> =>
    ipcRenderer.invoke('omni:routing-save', payload),
  getSecurityStatus: (): Promise<OmniSecurityStatus> => ipcRenderer.invoke('omni:security-status'),
  copySecurityToken: (kind: 'gateway' | 'admin' | 'mcp'): Promise<Record<string, unknown>> =>
    ipcRenderer.invoke('omni:security-copy-token', { kind }),
  rotateMcpToken: (payload: Record<string, unknown> = {}): Promise<Record<string, unknown>> =>
    ipcRenderer.invoke('omni:security-rotate-mcp-token', payload),
  getLoadStatus: (): Promise<OmniLoadStatusSnapshot> => ipcRenderer.invoke('omni:load-status'),
  resetLoadStats: (): Promise<OmniLoadStatusSnapshot> => ipcRenderer.invoke('omni:load-reset'),
  getMuseBridgeStatus: (): Promise<OmniMuseBridgeStatus> => ipcRenderer.invoke('omni:muse-bridge-status'),
  saveMuseBridgeConfig: (payload: Record<string, unknown>): Promise<OmniMuseBridgeStatus> =>
    ipcRenderer.invoke('omni:muse-bridge-config', payload),
  enableMuseBridge: (payload: Record<string, unknown> = {}): Promise<OmniMuseBridgeStatus> =>
    ipcRenderer.invoke('omni:muse-bridge-enable', payload),
  disableMuseBridge: (): Promise<OmniMuseBridgeStatus> => ipcRenderer.invoke('omni:muse-bridge-disable'),
  autoPairMuseBridge: (opts: Record<string, unknown> = {}): Promise<Record<string, unknown>> =>
    ipcRenderer.invoke('omni:muse-bridge-auto-pair', opts),
  copyMuseBridgeText: (text: string): Promise<Record<string, unknown>> =>
    ipcRenderer.invoke('omni:muse-bridge-copy-text', { text }),
};

function bootCustomPreload(): void {
  let modelList: CustomModelEntry[] = [];
  let renderVersion = 0;
  let searchTerm = '';
  let cancelModalOperation: (() => void) | undefined;
  const requireSuccess = (result: ActionResult): ActionResult => {
    if (!result?.success) throw new Error(result?.error || 'The operation could not be completed.');
    return result;
  };
  function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    return node;
  }
  function setStatus(target: HTMLElement, text: string, error = false): void {
    target.textContent = text;
    target.className = `agy-status${error ? ' agy-error' : ''}`;
  }
  function statusNode(): HTMLElement {
    const node = element('div', 'agy-status');
    node.setAttribute('role', 'status');
    node.setAttribute('aria-live', 'polite');
    return node;
  }
  function button(
    label: string,
    action: () => void | Promise<void>,
    status?: HTMLElement,
    primary = false,
  ): HTMLButtonElement {
    const node = element('button', `agy-btn${primary ? ' agy-primary' : ''}`, label);
    node.type = 'button';
    node.addEventListener('click', async () => {
      // Fleet saves read and replace complete model records. Other settings
      // actions must not submit an older record while that transaction is pending.
      if (node.disabled || fleetBusy) return;
      node.disabled = true;
      try {
        await action();
      } catch (error) {
        const target = status || document.getElementById('agy-main-status');
        if (target) setStatus(target, error instanceof Error ? error.message : String(error), true);
      } finally {
        node.disabled = false;
      }
    });
    return node;
  }
  function field(parent: HTMLElement, title: string, id: string, value = '', type = 'text'): HTMLInputElement {
    const label = element('label', 'agy-field');
    label.htmlFor = id;
    label.append(element('span', '', title));
    const input = element('input');
    input.id = id;
    input.type = type;
    input.value = value;
    input.autocomplete = 'off';
    label.append(input);
    parent.append(label);
    return input;
  }
  function selectField(
    parent: HTMLElement,
    title: string,
    id: string,
    options: [string, string][],
    value: string,
  ): HTMLSelectElement {
    const label = element('label', 'agy-field');
    label.htmlFor = id;
    label.append(element('span', '', title));
    const select = element('select');
    select.id = id;
    for (const [key, caption] of options) {
      const option = element('option', '', caption);
      option.value = key;
      select.append(option);
    }
    select.value = value;
    label.append(select);
    parent.append(label);
    return select;
  }
  function jsonField(parent: HTMLElement, title: string, id: string, value: unknown): HTMLTextAreaElement {
    const label = element('label', 'agy-field');
    label.htmlFor = id;
    label.append(element('span', '', title));
    const input = element('textarea');
    input.id = id;
    input.rows = 3;
    input.spellcheck = false;
    input.value = value ? JSON.stringify(value, null, 2) : '';
    input.placeholder = '{}';
    label.append(input);
    parent.append(label);
    return input;
  }
  function textAreaField(
    parent: HTMLElement,
    title: string,
    id: string,
    value: unknown,
    placeholder: string,
  ): HTMLTextAreaElement {
    const label = element('label', 'agy-field');
    label.htmlFor = id;
    label.append(element('span', '', title));
    const input = element('textarea');
    input.id = id;
    input.rows = 3;
    input.value = typeof value === 'string' ? value : '';
    input.placeholder = placeholder;
    label.append(input);
    parent.append(label);
    return input;
  }
  function readJson(input: HTMLTextAreaElement, title: string): Record<string, unknown> | undefined {
    if (!input.value.trim()) return undefined;
    try {
      const value = JSON.parse(input.value);
      if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error();
      return value;
    } catch {
      throw new Error(`${title} must be a JSON object.`);
    }
  }
  function readNumber(input: HTMLInputElement, title: string, minimum = 0): number | undefined {
    if (!input.value.trim()) return undefined;
    const value = Number(input.value);
    if (!Number.isSafeInteger(value) || value < minimum)
      throw new Error(`${title} must be a whole number of at least ${minimum}.`);
    return value;
  }
  function validUrl(value: string): string {
    let url: URL;
    try {
      url = new URL(value.trim());
    } catch {
      throw new Error('Enter a complete http:// or https:// API URL.');
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
      throw new Error('Use an HTTP or HTTPS URL. Enter credentials in the API key field.');
    return value.trim();
  }
  function detectAgyTheme(): 'light' | 'dark' {
    const html = document.documentElement;
    const body = document.body;
    const explicit = `${html.getAttribute('data-theme') || ''} ${body?.getAttribute('data-theme') || ''} ${html.getAttribute('data-color-mode') || ''}`.toLowerCase();
    if (explicit.includes('light')) return 'light';
    if (explicit.includes('dark')) return 'dark';
    const cls = `${html.className || ''} ${body?.className || ''}`;
    if (/\blight\b/i.test(cls) && !/\bdark\b/i.test(cls)) return 'light';
    if (/\bdark\b/i.test(cls)) return 'dark';
    const samples: (HTMLElement | null)[] = [
      document.querySelector<HTMLElement>('[role="dialog"],[aria-modal="true"],.settings-modal-container'),
      body,
      html,
    ];
    for (const node of samples) {
      if (!node) continue;
      const bg = window.getComputedStyle(node).backgroundColor;
      const match = bg && bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!match) continue;
      const alpha = match[4] === undefined ? 1 : Number(match[4]);
      if (alpha < 0.2) continue;
      const luminance = (0.299 * Number(match[1]) + 0.587 * Number(match[2]) + 0.114 * Number(match[3])) / 255;
      return luminance >= 0.5 ? 'light' : 'dark';
    }
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  function syncAgyTheme(): void {
    const theme = detectAgyTheme();
    document.documentElement.dataset.agyAddonTheme = theme;
    for (const id of ['agy-custom-models-section', 'agy-modal-overlay', 'agy-omni-system-panel', 'agy-omni-nav-item']) {
      const el = document.getElementById(id);
      if (el) el.dataset.agyTheme = theme;
    }
  }
  function installStyles(): void {
    syncAgyTheme();
    if (document.getElementById('agy-manager-style')) return;
    const style = element('style');
    style.id = 'agy-manager-style';
    style.textContent = `
      :root{
        --agy-bg:var(--background,#ffffff);--agy-card:var(--card,#ffffff);--agy-subtle:var(--muted,#f4f4f5);--agy-border:var(--card-border,var(--border,rgba(24,24,27,0.1)));
        --agy-fg:var(--foreground,#18181b);--agy-fg-strong:var(--foreground,#09090b);--agy-muted:var(--muted-foreground,#71717a);
        --agy-btn-bg:var(--secondary,#f4f4f5);--agy-btn-hover:var(--sidebar-secondary,#e4e4e7);--agy-btn-border:var(--card-border,var(--border,rgba(24,24,27,0.12)));
        --agy-primary-bg:var(--primary,#18181b);--agy-primary-fg:var(--primary-foreground,#ffffff);--agy-accent:var(--link,var(--primary,#4f79c4));
        --agy-ok:var(--success,#6d8f52);--agy-warn:var(--warning,#d9922b);--agy-err:var(--error,#c94a3a);--agy-ring-track:rgba(24,24,27,0.12);
        --agy-overlay:rgba(0,0,0,0.28);--agy-shadow:0 20px 60px rgba(0,0,0,0.14);
        --agy-input-bg:var(--muted,#ffffff);--agy-badge-bg:var(--secondary,#f4f4f5);--agy-badge-fg:var(--secondary-foreground,#52525b);
      }
      :root[data-agy-addon-theme="dark"],[data-agy-theme="dark"]{
        --agy-bg:var(--background,#101010);--agy-card:var(--card,#191919);--agy-subtle:var(--sidebar,#151515);--agy-border:var(--card-border,var(--border,rgba(255,255,255,0.1)));
        --agy-fg:var(--foreground,#cccccc);--agy-fg-strong:var(--foreground,#f4f4f5);--agy-muted:var(--muted-foreground,#8a8a8a);
        --agy-btn-bg:var(--secondary,#272727);--agy-btn-hover:var(--sidebar-secondary,#323236);--agy-btn-border:var(--card-border,rgba(255,255,255,0.12));
        --agy-primary-bg:var(--primary,#007acc);--agy-primary-fg:var(--primary-foreground,#ffffff);--agy-accent:var(--link,#6a9fcb);
        --agy-ok:var(--success,#7aae66);--agy-warn:var(--warning,#e8975f);--agy-err:var(--error,#de5555);--agy-ring-track:rgba(255,255,255,0.14);
        --agy-overlay:rgba(0,0,0,0.65);--agy-shadow:0 24px 80px rgba(0,0,0,0.55);
        --agy-input-bg:var(--muted,#151515);--agy-badge-bg:var(--secondary,#272727);--agy-badge-fg:var(--secondary-foreground,#b4b4b8);
      }
      #agy-custom-models-section,#agy-modal-overlay,#agy-omni-system-panel{font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,sans-serif;color:var(--agy-fg);box-sizing:border-box}
      #agy-custom-models-section *,#agy-modal-overlay *,#agy-omni-system-panel *{box-sizing:border-box}
      #agy-custom-models-section [hidden],#agy-modal-overlay [hidden],#agy-omni-system-panel [hidden]{display:none!important}
      #agy-custom-models-section{margin:28px 0 12px;padding:0;border:none;background:transparent;min-width:0}
      #agy-custom-models-section h2,#agy-modal-overlay h2,#agy-omni-system-panel h2{font-size:16px;margin:0;color:var(--agy-fg-strong);font-weight:600;letter-spacing:-0.01em}
      #agy-custom-models-section h3,#agy-omni-system-panel h3{font-size:13px;margin:0;color:var(--agy-fg-strong);font-weight:600}
      .agy-toolbar,.agy-actions,.agy-group-heading,.agy-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
      .agy-toolbar{justify-content:space-between;margin-bottom:8px}.agy-actions{margin:10px 0}
      .agy-muted{color:var(--agy-muted);font-size:12px;overflow-wrap:anywhere}
      .agy-group{margin-top:16px;border:1px solid var(--agy-border);border-radius:12px;background:var(--agy-card);overflow:hidden}
      .agy-group-heading{justify-content:space-between;padding:12px 16px;background:var(--agy-subtle);border-bottom:1px solid var(--agy-border)}
      .agy-group .agy-status{padding:0 16px}
      .agy-row{justify-content:space-between;padding:14px 16px;margin:0;border:none;border-top:1px solid var(--agy-border);border-radius:0;background:var(--agy-card)}
      .agy-group-heading + .agy-status + .agy-row,.agy-group-heading + .agy-row{border-top:none}
      .agy-row-info{flex:1;min-width:150px;overflow-wrap:anywhere}.agy-row[data-enabled="false"] .agy-row-info{opacity:.55}
      #agy-custom-models-section .agy-btn,#agy-modal-overlay .agy-btn,#agy-omni-system-panel .agy-btn{appearance:none;font:inherit;font-size:12px;font-weight:500;color:var(--agy-fg);background:var(--agy-btn-bg);border:1px solid var(--agy-btn-border);border-radius:8px;padding:6px 12px;cursor:pointer;white-space:nowrap;transition:background-color 140ms cubic-bezier(0.23,1,0.32,1),border-color 140ms cubic-bezier(0.23,1,0.32,1),opacity 140ms cubic-bezier(0.23,1,0.32,1)}
      #agy-custom-models-section .agy-primary,#agy-modal-overlay .agy-primary,#agy-omni-system-panel .agy-primary{background:var(--agy-primary-bg);color:var(--agy-primary-fg);border-color:var(--agy-primary-bg);font-weight:600}
      #agy-custom-models-section .agy-btn:hover,#agy-modal-overlay .agy-btn:hover,#agy-omni-system-panel .agy-btn:hover{background:var(--agy-btn-hover)}
      #agy-custom-models-section .agy-primary:hover,#agy-modal-overlay .agy-primary:hover,#agy-omni-system-panel .agy-primary:hover{opacity:.9;background:var(--agy-primary-bg)}
      #agy-custom-models-section .agy-btn:disabled,#agy-modal-overlay .agy-btn:disabled,#agy-omni-system-panel .agy-btn:disabled{opacity:.5;cursor:wait}
      #agy-custom-models-section :focus-visible,#agy-modal-overlay :focus-visible,#agy-omni-system-panel :focus-visible,#agy-omni-nav-item:focus-visible{outline:2px solid var(--agy-accent);outline-offset:2px}
      .agy-status{color:var(--agy-ok);font-size:12px;margin-top:6px;white-space:pre-wrap;overflow-wrap:anywhere}.agy-status:empty{display:none}.agy-error{color:var(--agy-err)}
      .agy-field{display:flex;flex-direction:column;gap:5px;margin-bottom:12px;min-width:0;color:var(--agy-muted)}
      #agy-custom-models-section input,#agy-modal-overlay input,#agy-modal-overlay select,#agy-modal-overlay textarea,#agy-omni-system-panel input,#agy-omni-system-panel select,#agy-omni-system-panel textarea{font:inherit;width:100%;background:var(--agy-input-bg);border:1px solid var(--agy-btn-border);border-radius:8px;color:var(--agy-fg-strong);padding:8px 10px;min-width:0}
      #agy-modal-overlay textarea,#agy-omni-system-panel textarea{font-family:ui-monospace,monospace;resize:vertical}#agy-modal-overlay input[type=checkbox],#agy-omni-system-panel input[type=checkbox]{width:auto;accent-color:var(--agy-accent)}
      #agy-modal-overlay{position:fixed;inset:0;z-index:999999;background:var(--agy-overlay);display:flex;align-items:center;justify-content:center;padding:20px}
      #agy-modal-card{width:680px;max-width:100%;max-height:90vh;overflow:auto;background:var(--agy-card);border:1px solid var(--agy-border);border-radius:14px;padding:24px;box-shadow:var(--agy-shadow)}
      .agy-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}.agy-discovery{max-height:240px;overflow:auto;margin:12px 0}
      .agy-choice{display:flex;gap:10px;align-items:center;padding:7px 0;overflow-wrap:anywhere}.agy-choice span{min-width:0}
      #agy-modal-overlay details{border:1px solid var(--agy-border);border-radius:10px;margin:12px 0;padding:12px}#agy-modal-overlay summary{cursor:pointer;margin-bottom:10px;font-weight:500;color:var(--agy-fg-strong)}
      .agy-fleet{margin:18px 0;border:1px solid var(--agy-border);border-radius:12px;padding:14px;min-width:0;background:var(--agy-card)}.agy-fleet-table{width:100%;border-collapse:separate;border-spacing:0 10px;text-align:left;table-layout:fixed}.agy-fleet-table td{padding:0}.agy-fleet-card{background:var(--agy-card);border:1px solid var(--agy-border);border-radius:10px;padding:16px;min-width:0}.agy-fleet-card-header{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.agy-fleet-card-header .agy-actions{margin:0}.agy-fleet-label{font-size:14px;font-weight:600;overflow-wrap:anywhere;color:var(--agy-fg-strong)}.agy-fleet-pools{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:12px;margin-top:14px}.agy-fleet-pool{border:1px solid var(--agy-border);border-radius:10px;padding:12px;background:var(--agy-subtle);min-width:0}.agy-fleet-pool .agy-actions{margin-bottom:0}.agy-fleet-account-state{margin-top:5px}.agy-pool-badge{display:inline-block;padding:2px 8px;border-radius:999px;background:var(--agy-badge-bg);color:var(--agy-badge-fg);border:1px solid var(--agy-border);font-size:11px;font-weight:500}.agy-pool-preferred,.agy-plan-pro{color:var(--agy-ok)}.agy-pool-disabled{color:var(--agy-err)}.agy-fleet-quotas{display:grid;gap:0;margin:8px 0 0;border:1px solid var(--agy-border);border-radius:10px;overflow:hidden;background:var(--agy-card)}.agy-quota-group{display:grid;gap:8px}.agy-quota-group-title{font-size:11px;font-weight:600;color:var(--agy-fg)}.agy-quota-bucket{min-width:0;padding:10px 12px}.agy-quota-heading{display:flex;justify-content:space-between;gap:8px;font-size:12px;flex-wrap:wrap}.agy-quota-bucket progress{display:block;width:100%;height:7px;margin:5px 0;accent-color:var(--agy-ok)}.agy-quota-bucket[data-exhausted="true"] progress{accent-color:var(--agy-err)}.agy-quota-bucket[data-exhausted="true"] .agy-quota-value{color:var(--agy-err)}.agy-quota-reset{font-size:11px;color:var(--agy-muted)}.agy-fleet-fallback{display:flex;align-items:center;gap:8px;font-size:12px}.agy-fleet-fallback input{width:auto!important;accent-color:var(--agy-ok)}.agy-fleet-details[hidden]{display:none}
      #agy-fleet-target-pool{font:inherit;color:var(--agy-fg-strong);background:var(--agy-input-bg);border:1px solid var(--agy-btn-border);border-radius:8px;padding:6px;max-width:240px}#agy-fleet-target-pool option{background:var(--agy-card);color:var(--agy-fg-strong)}
      .agy-model-search-box{padding:6px 8px}.agy-model-search-input{box-sizing:border-box;width:100%;font:inherit;color:inherit;background:transparent;border:1px solid var(--agy-btn-border);border-radius:6px;padding:6px}.agy-model-no-results{padding:8px;color:var(--agy-muted);font-size:12px}
      .agy-omni-logo{display:inline-block;width:16px;height:16px;border-radius:4px;object-fit:contain;vertical-align:middle;flex-shrink:0;margin-right:6px}
      .agy-omni-quota-card{margin:16px 0;min-width:0}
      .agy-omni-quota-acc{margin-top:10px;border:1px solid var(--agy-border);border-radius:12px;background:var(--agy-card);overflow:hidden}
      .agy-omni-quota-acc-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:nowrap;padding:12px 16px;background:var(--agy-subtle);border-bottom:1px solid var(--agy-border);min-width:0}
      .agy-omni-acc-name{font-size:13px;font-weight:600;color:var(--agy-fg-strong);min-width:0;flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .agy-omni-acc-head-row{display:flex;justify-content:space-between;align-items:center;gap:12px;width:100%;min-width:0;margin:0 0 2px 0}
      .agy-omni-tier-badge{flex-shrink:0}
      .agy-omni-limit-row{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:14px 16px;border-top:1px solid var(--agy-border)}
      .agy-omni-limit-row:first-of-type{border-top:none}
      .agy-omni-limit-title{font-size:13px;font-weight:500;color:var(--agy-fg-strong)}
      .agy-omni-limit-right{display:flex;align-items:center;gap:10px;flex-shrink:0}
      .agy-omni-limit-pct{font-size:13px;font-weight:600;color:var(--agy-fg-strong);font-variant-numeric:tabular-nums;min-width:38px;text-align:right}
      .agy-omni-ring{width:26px;height:26px;transform:rotate(-90deg);display:block;flex-shrink:0}
      [data-agy-omni-hidden="1"]{display:none!important}
      [data-agy-omni-dimmed="1"]{background:transparent!important;color:var(--secondary-foreground,var(--agy-muted))!important}
      [data-agy-omni-dimmed="1"] span{color:var(--secondary-foreground,var(--agy-muted))!important}
      .agy-omni-nav-section-head{padding:16px 16px 2px}
      .agy-omni-nav-section-title{margin:0;font-size:11px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:var(--muted-foreground,var(--agy-muted));user-select:none}
      .agy-omni-nav-wrap{position:relative;margin:0 8px}
      .agy-omni-nav-item{appearance:none;display:flex;align-items:center;gap:6px;width:100%;min-height:28px;text-align:left;font-family:inherit;font-size:13px;line-height:1.35;font-weight:400;color:var(--secondary-foreground,var(--agy-fg));background:transparent;border:none;border-radius:8px;padding:4px 8px;cursor:pointer;outline:none;transition:background-color 140ms cubic-bezier(0.23,1,0.32,1),color 140ms cubic-bezier(0.23,1,0.32,1),opacity 140ms cubic-bezier(0.23,1,0.32,1)}
      .agy-omni-nav-item:hover{background:var(--sidebar-muted,var(--agy-btn-hover));color:var(--foreground,var(--agy-fg-strong))}
      .agy-omni-nav-item[data-active="true"]{background:var(--sidebar-secondary,var(--agy-subtle));color:var(--foreground,var(--agy-fg-strong));font-weight:500}
      .agy-omni-nav-item .agy-omni-logo{margin-right:0;width:16px;height:16px}
      .agy-omni-nav-label{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;user-select:none}
      #agy-omni-system-panel{width:100%;max-width:780px;margin:0 auto;padding:28px 36px 56px;min-width:0;color:var(--agy-fg);overscroll-behavior:contain}
      #agy-omni-system-panel.agy-omni-panel-fallback{margin:24px 0 12px;padding:20px 0 0;max-width:100%;border-top:1px solid var(--agy-border)}
      [data-agy-omni-scroll-host="1"]{overflow-y:auto!important;overflow-x:hidden!important;min-height:0!important;max-height:100%!important}
      .agy-omni-quota-list{display:flex;flex-direction:column;min-width:0}
      .agy-omni-header{display:flex;flex-direction:column;gap:4px;margin-bottom:20px}
      .agy-omni-header-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .agy-omni-header-row h2{font-size:20px!important;font-weight:600!important;letter-spacing:-0.02em!important;line-height:1.3;color:var(--agy-fg-strong)}
      .agy-omni-header-row .agy-omni-logo{margin-right:0}
      .agy-omni-subtabs{display:inline-flex;max-width:100%;gap:2px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding:3px;border-radius:9999px;background:var(--agy-subtle);border:1px solid var(--agy-border);margin:0 0 20px}
      .agy-omni-subtabs::-webkit-scrollbar{display:none}
      .agy-omni-subtab{appearance:none;flex:0 0 auto;text-align:center;font:inherit;font-size:12px;font-weight:500;color:var(--agy-muted);background:transparent;border:1px solid transparent;border-radius:9999px;padding:6px 14px;cursor:pointer;white-space:nowrap;transition:background-color 150ms cubic-bezier(0.23,1,0.32,1),border-color 150ms cubic-bezier(0.23,1,0.32,1),color 150ms cubic-bezier(0.23,1,0.32,1),box-shadow 150ms cubic-bezier(0.23,1,0.32,1)}
      @media(hover:hover) and (pointer:fine){.agy-omni-subtab:hover{color:var(--agy-fg-strong)}}
      .agy-omni-subtab[aria-selected="true"]{background:var(--agy-card);color:var(--agy-fg-strong);border-color:var(--agy-border);box-shadow:0 1px 2px rgba(0,0,0,0.06);font-weight:600}
      .agy-omni-tab-panel{opacity:1;transform:translateY(0);transition:opacity 150ms cubic-bezier(0.23,1,0.32,1),transform 150ms cubic-bezier(0.23,1,0.32,1)}
      .agy-omni-section-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 10px}
      .agy-omni-card{border:1px solid var(--agy-border);border-radius:12px;background:transparent;padding:16px;margin-bottom:16px;min-width:0}
      .agy-omni-kv-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;margin-top:14px;border:1px solid var(--agy-border);border-radius:10px;overflow:hidden;background:var(--agy-border)}
      .agy-omni-kv{padding:10px 14px;background:var(--agy-bg);min-width:0}
      .agy-omni-kv-label{font-size:11px;color:var(--agy-muted);margin-bottom:3px}
      .agy-omni-kv-val{font-size:12px;font-weight:500;color:var(--agy-fg-strong);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .agy-omni-acc-row{display:flex;flex-direction:column;gap:8px;padding:12px 16px;border-top:1px solid var(--agy-border);background:transparent}
      .agy-omni-acc-row:first-child{border-top:none}
      .agy-omni-acc-row[data-enabled="false"] .agy-omni-acc-meta{opacity:.55}
      .agy-omni-acc-top,.agy-omni-acc-bottom{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
      #agy-omni-system-panel .agy-group{margin-top:12px;border:1px solid var(--agy-border);border-radius:12px;background:transparent;overflow:hidden}
      #agy-omni-system-panel .agy-row{padding:12px 16px;background:transparent}
      #agy-omni-system-panel .agy-toolbar{margin-bottom:10px}
      #agy-omni-system-panel .agy-btn{height:30px;padding:0 12px;display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:8px;font-size:12px;font-weight:500}
      #agy-omni-system-panel .agy-pool-badge{font-size:10px;font-weight:600;line-height:1.2;padding:2px 7px;border-radius:999px}
      .agy-omni-badge-ok{color:var(--agy-ok)}.agy-omni-badge-warn{color:var(--agy-warn)}.agy-omni-badge-err{color:var(--agy-err)}.agy-omni-badge-accent{color:var(--agy-accent)}
      .agy-omni-rule-row{display:grid;grid-template-columns:minmax(110px,1fr) minmax(170px,2fr) auto;gap:8px;align-items:center;margin-bottom:8px}
      .agy-omni-toggle{display:flex;align-items:flex-start;gap:10px;padding:12px 14px;border-radius:10px;background:transparent;border:1px solid var(--agy-border);cursor:pointer;margin-bottom:12px}
      .agy-omni-notice{border:1px solid var(--agy-border);border-left:3px solid var(--agy-warn);border-radius:10px;background:var(--agy-subtle);padding:12px 14px;font-size:12px;line-height:1.5;color:var(--agy-fg)}
      .agy-omni-alert-banner{border:1px solid var(--agy-border);border-left:3px solid var(--agy-warn);border-radius:10px;background:var(--agy-subtle);padding:10px 14px;margin-bottom:12px;font-size:12px;line-height:1.45;color:var(--agy-fg)}
      .agy-omni-alert-banner[data-level="critical"]{border-left-color:var(--agy-danger,#dc2626)}
      .agy-omni-load-badge{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:600;border:1px solid var(--agy-border);background:var(--agy-subtle);color:var(--agy-fg);font-variant-numeric:tabular-nums}
      .agy-omni-load-badge[data-level="ok"]{color:var(--agy-ok,#16a34a)}
      .agy-omni-load-badge[data-level="warn"]{color:var(--agy-warn,#d97706)}
      .agy-omni-load-badge[data-level="critical"]{color:var(--agy-danger,#dc2626)}
      .agy-omni-code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;background:var(--agy-subtle);padding:2px 6px;border-radius:6px;border:1px solid var(--agy-border)}
      .agy-omni-inline-num{width:58px!important;padding:4px 6px!important;text-align:center;font-variant-numeric:tabular-nums}
      @media(max-width:600px){.agy-grid,.agy-omni-kv-grid{grid-template-columns:1fr}.agy-omni-rule-row{grid-template-columns:1fr}#agy-modal-card{padding:16px}#agy-omni-system-panel{padding:16px}.agy-row .agy-actions{width:100%}}
      @media(prefers-reduced-motion:reduce){#agy-custom-models-section .agy-btn,#agy-modal-overlay .agy-btn,#agy-omni-system-panel .agy-btn,.agy-omni-nav-item,.agy-omni-subtab,.agy-omni-tab-panel{transition:none}}
    `;
    document.head.append(style);
    window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', syncAgyTheme);
  }
  function openModal(title: string): { body: HTMLElement; status: HTMLElement; close: () => void } {
    cancelModalOperation?.();
    cancelModalOperation = undefined;
    document.getElementById('agy-modal-overlay')?.remove();
    const previousFocus = document.activeElement as HTMLElement | null;
    const overlay = element('div');
    overlay.id = 'agy-modal-overlay';
    const card = element('div');
    card.id = 'agy-modal-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'agy-modal-title');
    const header = element('div', 'agy-toolbar');
    const heading = element('h2', '', title);
    heading.id = 'agy-modal-title';
    const close = () => {
      if (!overlay.isConnected) return;
      cancelModalOperation?.();
      cancelModalOperation = undefined;
      overlay.remove();
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
    header.append(heading, button('Close', close));
    const body = element('div');
    const status = statusNode();
    card.append(header, body, status);
    overlay.append(card);
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) close();
    });
    overlay.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
      if (event.key !== 'Tab') return;
      const controls = Array.from(
        card.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select,textarea,summary'),
      );
      const first = controls[0],
        last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    });
    document.body.append(overlay);
    header.querySelector('button')?.focus();
    return { body, status, close };
  }

  function createGoogleAccountPanel(
    parent: HTMLElement,
    initialAccounts: GoogleAccountEntry[],
    modelName?: string,
  ): () => GoogleAccountEntry[] {
    let accounts = initialAccounts.map((account) => ({ ...account }));
    const locallyEdited = new Set<string>();
    let accountOperationAttempt = 0;
    let accountOperationPending = false;
    const panel = element('details');
    panel.open = true;
    panel.append(element('summary', '', 'Google accounts'));
    panel.append(
      element(
        'p',
        'agy-muted',
        'Add up to 50 accounts you own using Antigravity sign-in, your Desktop OAuth client, or a credential file. Save the model to retain changes. Existing secrets stay masked. Prepare account checks the Cloud Code project and may activate the available free tier.',
      ),
    );
    const list = element('div');
    list.id = 'agy-google-accounts-list';
    const editor = element('div');
    const status = statusNode();
    const randomId = () => `account-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    const addAccount = (account: GoogleAccountEntry) => {
      if (!account.id || (!account.refreshToken && !account.accessToken))
        throw new Error('An account needs an ID and a refresh token or access token.');
      if (account.refreshToken && !account.clientId)
        throw new Error('An OAuth client ID is required with a refresh token.');
      const index = accounts.findIndex((value) => value.id === account.id);
      if (index < 0) {
        if (accounts.length >= 50) throw new Error('A model can contain at most 50 Google accounts.');
        accounts.push(account);
      } else accounts[index] = account;
      locallyEdited.add(account.id);
      renderAccounts();
    };
    function editAccount(account?: GoogleAccountEntry): void {
      editor.replaceChildren();
      editor.append(element('h3', '', account ? 'Edit account' : 'Add account credentials'));
      const accountGrid = element('div', 'agy-grid');
      const id = field(accountGrid, 'Account ID', 'agy-account-id', account?.id || randomId());
      const label = field(accountGrid, 'Label', 'agy-account-label', account?.label || '');
      const clientId = field(accountGrid, 'Desktop OAuth client ID', 'agy-account-client-id', account?.clientId || '');
      const clientSecret = field(
        accountGrid,
        'OAuth client secret (if required)',
        'agy-account-client-secret',
        account?.clientSecret || '',
        'password',
      );
      const refresh = field(
        accountGrid,
        'Refresh token',
        'agy-account-refresh-token',
        account?.refreshToken || '',
        'password',
      );
      const access = field(
        accountGrid,
        'Access token (optional with refresh token)',
        'agy-account-access-token',
        account?.accessToken || '',
        'password',
      );
      const expires = field(
        accountGrid,
        'Access token expiry (Unix milliseconds)',
        'agy-account-expires-at',
        account?.expiresAt != null ? String(account.expiresAt) : '',
        'number',
      );
      const project = field(accountGrid, 'Cloud project (optional)', 'agy-account-project', account?.project || '');
      editor.append(accountGrid);
      const actions = element('div', 'agy-actions');
      actions.append(
        button(
          'Apply account',
          () => {
            const accountId = id.value.trim();
            if (account && accountId !== account.id && accounts.some((value) => value.id === accountId))
              throw new Error('That account ID already exists.');
            const updated: GoogleAccountEntry = {
              id: accountId,
              label: label.value.trim(),
              clientId: clientId.value.trim(),
              clientSecret: clientSecret.value.trim(),
              refreshToken: refresh.value.trim(),
              accessToken: access.value.trim(),
              expiresAt: readNumber(expires, 'Token expiry', 1),
              project: project.value.trim(),
              authMode: account?.authMode,
              cloudCodeEndpoint: account?.cloudCodeEndpoint,
              enabled: account?.enabled !== false,
            };
            // IDs bind masked secrets to their stored record, so changing an existing ID requires fresh credentials.
            if (
              account &&
              accountId !== account.id &&
              [updated.refreshToken, updated.accessToken, updated.clientSecret].some((value) => value?.includes('***'))
            )
              throw new Error('Keep the account ID unchanged when using masked credentials.');
            addAccount(updated);
            if (account && accountId !== account.id) accounts = accounts.filter((value) => value.id !== account.id);
            editor.replaceChildren();
            renderAccounts();
            setStatus(status, 'Account updated. Save the model to keep these changes.');
          },
          status,
        ),
        button('Cancel account edit', () => editor.replaceChildren(), status),
      );
      editor.append(actions);
    }
    function renderAccounts(): void {
      list.replaceChildren();
      if (!accounts.length) list.append(element('p', 'agy-muted', 'No Google accounts configured.'));
      for (const account of accounts) {
        const row = element('div', 'agy-row');
        const info = element('div', 'agy-row-info');
        info.append(
          element('strong', '', account.label || account.id),
          element(
            'div',
            'agy-muted',
            `${account.id} · ${account.enabled === false ? 'Disabled' : 'Enabled'}${account.project ? ` · ${account.project}` : ''}`,
          ),
        );
        const actions = element('div', 'agy-actions');
        actions.append(
          button('Edit account', () => editAccount(account), status),
          button(
            account.enabled === false ? 'Enable account' : 'Disable account',
            () => {
              account.enabled = account.enabled === false;
              renderAccounts();
            },
            status,
          ),
          button(
            'Test account',
            async () => {
              setStatus(status, 'Checking account access and quota…');
              const result = await ipcRenderer.invoke(
                'storage:google-test-account',
                modelName && !locallyEdited.has(account.id)
                  ? { modelName, accountId: account.id }
                  : { account, ...(modelName ? { modelName } : {}) },
              );
              requireSuccess(result);
              setStatus(
                status,
                result.message ||
                  (result.quota
                    ? `Account verified. Quota: ${JSON.stringify(result.quota)}`
                    : 'Account verified. Generation was not tested.'),
              );
            },
            status,
          ),
          button(
            'Prepare account',
            async () => {
              if (accountOperationPending)
                throw new Error('Wait for the current Google account operation or cancel it.');
              accountOperationPending = true;
              const attempt = ++accountOperationAttempt;
              const cancel = () => {
                accountOperationAttempt++;
                void ipcRenderer.invoke('storage:google-login-cancel').catch(() => {});
              };
              cancelModalOperation = cancel;
              try {
                setStatus(status, 'Preparing account access and Cloud Code project…');
                const result = await ipcRenderer.invoke('storage:google-account-prepare', {
                  ...(modelName && !locallyEdited.has(account.id)
                    ? { modelName, accountId: account.id }
                    : { account, ...(modelName ? { modelName } : {}) }),
                  allowOnboard: true,
                });
                if (!panel.isConnected || accountOperationAttempt !== attempt) return;
                requireSuccess(result);
                if (!accounts.some((value) => value.id === account.id)) return;
                if (!result.account || result.account.id !== account.id)
                  throw new Error('Account preparation did not return the selected account.');
                addAccount({ ...account, ...(result.account as GoogleAccountEntry) });
                setStatus(
                  status,
                  result.message ||
                    'Account prepared. Save the model to retain the project. Generation was not tested.',
                );
              } finally {
                accountOperationPending = false;
                if (cancelModalOperation === cancel) cancelModalOperation = undefined;
              }
            },
            status,
          ),
          button(
            'Remove account',
            () => {
              accounts = accounts.filter((value) => value.id !== account.id);
              locallyEdited.delete(account.id);
              renderAccounts();
            },
            status,
          ),
        );
        row.append(info, actions);
        list.append(row);
      }
    }
    const actions = element('div', 'agy-actions');
    actions.append(
      button('Add account', () => editAccount(), status),
      button(
        'Pool status',
        async () => {
          const result = await ipcRenderer.invoke('storage:google-pool-status');
          if (result?.success === false) requireSuccess(result);
          setStatus(status, JSON.stringify(result, null, 2));
        },
        status,
      ),
    );
    const login = element('details');
    login.append(element('summary', '', 'Sign in with Google'));
    const loginMode = selectField(
      login,
      'Sign-in method',
      'agy-google-login-auth-mode',
      [
        ['antigravity', 'Antigravity account'],
        ['custom', 'My Desktop OAuth client'],
      ],
      'antigravity',
    );
    const loginHelp = element('p', 'agy-muted');
    login.append(loginHelp);
    const loginLabel = field(login, 'Account label', 'agy-google-login-label');
    const loginClient = field(login, 'Desktop OAuth client ID', 'agy-google-login-client-id');
    const loginSecret = field(
      login,
      'OAuth client secret (if required)',
      'agy-google-login-client-secret',
      '',
      'password',
    );
    const updateLoginMode = () => {
      const native = loginMode.value === 'antigravity';
      loginClient.closest('label')!.hidden = native;
      loginSecret.closest('label')!.hidden = native;
      loginHelp.textContent = native
        ? 'Sign in through your browser using the installed Antigravity app’s OAuth client. This prepares your Cloud Code project and may activate the available free tier. A recognized Antigravity installation is required. Repeat for each account, then save the model. Generation must be tested separately.'
        : 'Enter a Desktop OAuth client from your Google Cloud project. Your project and account must have access to the configured Cloud Code service. Repeat Sign in with Google for each account, then save the model.';
    };
    loginMode.addEventListener('change', updateLoginMode);
    updateLoginMode();
    const loginActions = element('div', 'agy-actions');
    loginActions.append(
      button(
        'Sign in with Google',
        async () => {
          const authMode = loginMode.value === 'custom' ? 'custom' : 'antigravity';
          if (authMode === 'custom' && !loginClient.value.trim())
            throw new Error('Enter your Desktop OAuth client ID.');
          if (accountOperationPending) throw new Error('Wait for the current Google account operation or cancel it.');
          accountOperationPending = true;
          const attempt = ++accountOperationAttempt;
          const cancel = () => {
            accountOperationAttempt++;
            void ipcRenderer.invoke('storage:google-login-cancel').catch(() => {});
          };
          cancelModalOperation = cancel;
          for (const input of [loginMode, loginLabel, loginClient, loginSecret]) input.disabled = true;
          setStatus(
            status,
            authMode === 'antigravity'
              ? 'Complete consent in your browser, then wait for account preparation. Browser login expires after two minutes.'
              : 'Complete consent in your browser. This login expires after two minutes.',
          );
          try {
            const result = await ipcRenderer.invoke('storage:google-login', {
              authMode,
              ...(authMode === 'custom'
                ? { clientId: loginClient.value.trim(), clientSecret: loginSecret.value.trim() || undefined }
                : {}),
              label: loginLabel.value.trim() || undefined,
            });
            if (!panel.isConnected || accountOperationAttempt !== attempt) return;
            requireSuccess(result);
            if (!result.account) throw new Error('Google login did not return an account.');
            addAccount(result.account as GoogleAccountEntry);
            loginSecret.value = '';
            setStatus(
              status,
              'Account authorized. Save the model within 10 minutes to retain it; otherwise sign in again. Use Test account to check service access and quota, then Test generation to verify a model response.',
            );
          } finally {
            accountOperationPending = false;
            for (const input of [loginMode, loginLabel, loginClient, loginSecret]) input.disabled = false;
            if (cancelModalOperation === cancel) cancelModalOperation = undefined;
          }
        },
        status,
      ),
      button(
        'Cancel Google login',
        async () => {
          accountOperationAttempt++;
          requireSuccess(await ipcRenderer.invoke('storage:google-login-cancel'));
          cancelModalOperation = undefined;
          setStatus(status, 'Google login cancelled.');
        },
        status,
      ),
    );
    login.append(loginActions);
    const importer = element('details');
    importer.append(element('summary', '', 'Import account credentials'));
    importer.append(
      element(
        'p',
        'agy-muted',
        'Import your own authorized_user JSON, an account object, or an accounts array. Importing does not open a browser or make network requests.',
      ),
    );
    const accountJson = jsonField(importer, 'Account JSON', 'agy-google-account-json', undefined);
    const file = field(importer, 'Credential JSON file', 'agy-google-account-file', '', 'file');
    file.accept = '.json,application/json';
    file.addEventListener('change', async () => {
      try {
        const selected = file.files?.[0];
        if (!selected) return;
        if (selected.size > 512 * 1024) throw new Error('Account files must be smaller than 512 KB.');
        accountJson.value = await selected.text();
      } catch (error) {
        setStatus(status, String(error), true);
      }
    });
    importer.append(
      button(
        'Import accounts',
        () => {
          let data: unknown;
          try {
            data = JSON.parse(accountJson.value);
          } catch {
            throw new Error('Account credentials must be valid JSON.');
          }
          const root = data as { accounts?: unknown[]; googleAccounts?: unknown[] };
          const values = Array.isArray(data) ? data : root?.accounts || root?.googleAccounts || [data];
          if (!Array.isArray(values) || !values.length || values.length + accounts.length > 50)
            throw new Error('Import between 1 and 50 accounts.');
          const incoming = values.map((value) => {
            if (!value || typeof value !== 'object' || Array.isArray(value))
              throw new Error('Each account must be a JSON object.');
            const entry = value as Record<string, unknown>;
            const text = (key: string, alternate = key): string => String(entry[key] || entry[alternate] || '');
            const account: GoogleAccountEntry = {
              id: text('id') || randomId(),
              label: text('label', 'accountEmail') || 'Imported account',
              refreshToken: text('refreshToken', 'refresh_token'),
              accessToken: text('accessToken', 'access_token'),
              clientId: text('clientId', 'client_id'),
              clientSecret: text('clientSecret', 'client_secret'),
              project: text('project', 'quota_project_id'),
              ...(entry.authMode === 'custom' || entry.authMode === 'antigravity' ? { authMode: entry.authMode } : {}),
              ...(entry.cloudCodeEndpoint ? { cloudCodeEndpoint: text('cloudCodeEndpoint') } : {}),
              enabled: entry.enabled !== false,
              ...(entry.expiresAt != null ? { expiresAt: Number(entry.expiresAt) } : {}),
            };
            if (!account.refreshToken && !account.accessToken)
              throw new Error('An imported account must contain a refresh token or access token.');
            if (account.refreshToken && !account.clientId)
              throw new Error('An imported refresh token requires its OAuth client ID.');
            return account;
          });
          for (const account of incoming) addAccount(account);
          accountJson.value = '';
          file.value = '';
          setStatus(status, `Imported ${incoming.length} accounts. Save the model to encrypt and retain them.`);
        },
        status,
      ),
    );
    panel.append(list, actions, editor, login, importer, status);
    parent.append(panel);
    renderAccounts();
    return () => accounts.map((account) => ({ ...account }));
  }
  const nonSettingsContent =
    '#agy-custom-models-section,#agy-omni-system-panel,#agy-omni-nav-item,#agy-modal-overlay,button,nav,[role="tablist"],article,[role="article"],pre,code,' +
    '[data-testid="conversation-view"],[data-testid="autoscroll-viewport"],[role="log"]';
  function isSettingsContent(node: HTMLElement): boolean {
    if (node.closest(nonSettingsContent)) return false;
    for (let ancestor: HTMLElement | null = node; ancestor; ancestor = ancestor.parentElement) {
      if (ancestor.hidden || ancestor.getAttribute('aria-hidden') === 'true') return false;
      const style = window.getComputedStyle(ancestor);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  }
  function findRefreshButton(root: ParentNode): HTMLButtonElement | null {
    return (
      Array.from(root.querySelectorAll('button')).find(
        (node) =>
          !node.closest('#agy-custom-models-section') &&
          isSettingsContent(node.parentElement || node) &&
          (node.textContent?.trim() === 'Refresh' ||
            /refresh quota/i.test(`${node.getAttribute('aria-label') || ''} ${node.title || ''}`)),
      ) || null
    );
  }
  async function modelsChanged(): Promise<void> {
    const restore = captureScrollPosition(document.getElementById('agy-custom-models-section') || document.body);
    fleetEpoch++;
    quotaCache.clear();
    customModelsCache.ts = 0;
    await renderCustomModelsList();
    const mount = findSettingsMount();
    if (mount) findRefreshButton(mount)?.click();
    restore();
  }
  // Some providers use spaces in their model IDs (#129). The ID is sent as given;
  // only the generated saved name replaces whitespace, so it stays one token.
  function savedNameFor(provider: string, id: string): string {
    return `models/${provider}/${id.trim().replace(/\s+/g, '-')}`;
  }
  function uniqueName(base: string): string {
    let name = base,
      index = 2;
    while (modelList.some((model) => model.name === name)) name = `${base}-${index++}`;
    return name;
  }
  function captureScrollPosition(node: HTMLElement): () => void {
    const positions = new Map<HTMLElement, { top: number; left: number }>();
    for (let parent: HTMLElement | null = node; parent; parent = parent.parentElement)
      positions.set(parent, { top: parent.scrollTop, left: parent.scrollLeft });
    const scrollingElement = document.scrollingElement as HTMLElement | null;
    if (scrollingElement && !positions.has(scrollingElement))
      positions.set(scrollingElement, { top: scrollingElement.scrollTop, left: scrollingElement.scrollLeft });
    return () => {
      for (const [element, position] of positions) {
        if (!element.isConnected) continue;
        element.scrollTop = position.top;
        element.scrollLeft = position.left;
      }
    };
  }
  function openDeleteModelModal(model: CustomModelEntry): void {
    const { body, status, close } = openModal('Delete model');
    body.append(
      element('p', '', `Delete “${model.displayName || model.name}”?`),
      element('p', 'agy-muted', 'This removes the saved model configuration from this app.'),
    );
    const actions = element('div', 'agy-actions');
    actions.append(
      button('Cancel', close),
      button(
        'Delete model',
        async () => {
          const visibleRows = Array.from(
            document.querySelectorAll<HTMLElement>('#agy-custom-models-content [data-model-name]'),
          );
          const deletedIndex = visibleRows.findIndex((row) => row.dataset.modelName === model.name);
          const adjacentNames = [
            ...visibleRows.slice(deletedIndex + 1),
            ...visibleRows.slice(0, deletedIndex).reverse(),
          ].map((row) => row.dataset.modelName);
          setStatus(status, 'Deleting model…');
          requireSuccess(await storageAPI.deleteCustomModel(model.name));
          // The user may have closed this dialog while storage was updating.
          const dialogStillOpen = body.isConnected;
          if (dialogStillOpen) close();
          const focusAfterClose = document.activeElement;
          await modelsChanged();
          if (
            dialogStillOpen &&
            !document.getElementById('agy-modal-overlay') &&
            (document.activeElement === document.body || document.activeElement === focusAfterClose)
          ) {
            const remainingRows = Array.from(
              document.querySelectorAll<HTMLElement>('#agy-custom-models-content [data-model-name]'),
            );
            const adjacentRow = adjacentNames
              .map((name) => remainingRows.find((row) => row.dataset.modelName === name))
              .find(Boolean);
            const nextFocus =
              Array.from(adjacentRow?.querySelectorAll<HTMLButtonElement>('button') || []).find(
                (button) => button.textContent === 'Delete',
              ) || document.getElementById('agy-add-model');
            nextFocus?.focus({ preventScroll: true });
          }
        },
        status,
        true,
      ),
    );
    body.append(actions);
  }
  const quotaCache = new Map<string, { quota?: AccountQuota; error?: string; at: number }>();
  let fleetEpoch = 0;
  let fleetBusy = false;
  let fleetError = '';
  let fleetCollapsed = false;
  let fleetTargetPool = '';
  try {
    fleetCollapsed = localStorage.getItem('agy_google_fleet_collapsed') === 'true';
  } catch {}
  let fleetRefreshing = false;
  let fleetTimer: ReturnType<typeof setInterval> | undefined;
  function fleetMembers(models: CustomModelEntry[]) {
    const members: { account: GoogleAccountEntry; owner: CustomModelEntry }[] = [];
    for (const model of models) {
      if (model.provider !== 'google-cloudcode' || !Array.isArray(model.googleAccounts)) continue;
      for (const account of model.googleAccounts as GoogleAccountEntry[]) {
        if (!account?.id) continue;
        members.push({ account, owner: model });
      }
    }
    return members;
  }
  function fleetAccounts(models: CustomModelEntry[]) {
    const rows = new Map<string, { identity: string; members: ReturnType<typeof fleetMembers> }>();
    for (const member of fleetMembers(models)) {
      const { owner, account } = member;
      const email = (account.email || quotaCache.get(quotaKey(owner, account))?.quota?.email)?.trim();
      // Only a known email identifies a shared account. Unknown memberships stay
      // separate, and grouping never replaces the original owner/account used by actions.
      const key = email ? `email:${email.toLowerCase()}` : `member:${owner.name}:${account.id}`;
      const row = rows.get(key);
      if (row) row.members.push(member);
      else rows.set(key, { identity: email || account.label || account.id, members: [member] });
    }
    return [...rows.values()];
  }
  function quotaKey(model: CustomModelEntry, account: GoogleAccountEntry) {
    return JSON.stringify([
      model.name,
      model.apiUrl,
      model.externalModelName,
      account.id,
      account.email,
      account.clientId,
      account.project,
      account.authMode,
      account.cloudCodeEndpoint,
    ]);
  }
  async function connectFleetAccount(modelName: string, replaceAccountId?: string): Promise<void> {
    const { body, status, close } = openModal(replaceAccountId ? 'Reconnect Google account' : 'Add Google account');
    body.append(
      element('p', 'agy-muted', `Complete Google sign-in in your browser. The account is saved to ${modelName}.`),
    );
    cancelModalOperation = () => {
      void ipcRenderer.invoke('storage:google-login-cancel');
    };
    setStatus(status, 'Waiting for Google sign-in…');
    try {
      const result = (await ipcRenderer.invoke('storage:google-login', { authMode: 'antigravity' })) as ActionResult & {
        account?: GoogleAccountEntry;
      };
      if (!body.isConnected) return;
      requireSuccess(result);
      if (!result.account) throw new Error('Google did not return an account.');
      requireSuccess(
        await ipcRenderer.invoke('storage:google-link-account', {
          modelName,
          accountId: result.account.id,
          ...(replaceAccountId ? { replaceAccountId } : {}),
        }),
      );
      quotaCache.clear();
      cancelModalOperation = undefined;
      close();
      await modelsChanged();
    } catch (error) {
      if (body.isConnected) setStatus(status, error instanceof Error ? error.message : String(error), true);
    }
  }
  function removeFleetAccount(account: GoogleAccountEntry, modelName: string) {
    const { body, status, close } = openModal('Remove Google account');
    body.append(
      element(
        'p',
        '',
        `Remove ${account.email || account.label || account.id} from ${modelName}? This model will be disabled if no enabled account remains. Other model pools and your IDE login are preserved.`,
      ),
    );
    body.append(
      button(
        'Remove account',
        async () => {
          requireSuccess(
            await ipcRenderer.invoke('storage:google-remove-account', { modelName, accountId: account.id }),
          );
          quotaCache.clear();
          close();
          await modelsChanged();
        },
        status,
      ),
      button('Cancel', close),
    );
  }
  async function runFleetAction(action: () => Promise<void>): Promise<void> {
    if (fleetBusy) throw new Error('Wait for the current account change to finish.');
    fleetBusy = true;
    fleetError = '';
    renderGoogleFleet();
    const disabledStates = new Map<
      HTMLButtonElement | HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
      boolean
    >();
    const roots = document.querySelectorAll<HTMLElement>('#agy-custom-models-section, #agy-modal-overlay');
    for (const root of roots) {
      for (const control of root.querySelectorAll<
        HTMLButtonElement | HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >('button,input,select,textarea')) {
        disabledStates.set(control, control.disabled);
        control.disabled = true;
      }
    }
    try {
      await action();
    } catch (error) {
      fleetError = error instanceof Error ? error.message : String(error);
      throw error;
    } finally {
      // Keep the lock until fresh records replace the old model/group closures.
      // The button helper also guards controls created during an async rerender.
      try {
        await modelsChanged();
      } finally {
        fleetBusy = false;
        for (const [control, wasDisabled] of disabledStates) {
          if (control.isConnected) control.disabled = wasDisabled;
        }
        renderGoogleFleet();
        void refreshFleetQuotas();
      }
    }
  }
  async function updateFleetAccounts(
    members: ReturnType<typeof fleetMembers>,
    update: (account: GoogleAccountEntry) => GoogleAccountEntry,
    updateAvailability = false,
  ): Promise<void> {
    // Read current records and save each owner once. A card is a display grouping;
    // its members retain their original IDs, credentials, projects and endpoints.
    const current = await storageAPI.getCustomModels();
    for (const owner of current) {
      const selected = new Set(members.filter((m) => m.owner.name === owner.name).map((m) => m.account.id));
      if (!selected.size || !Array.isArray(owner.googleAccounts)) continue;
      const accounts = owner.googleAccounts as GoogleAccountEntry[];
      const updated = accounts.map((account) => (selected.has(account.id) ? update(account) : account));
      const hadEnabled = accounts.some((account) => account.enabled !== false);
      const hasEnabled = updated.some((account) => account.enabled !== false);
      requireSuccess(
        await storageAPI.saveCustomModel({
          ...owner,
          googleAccounts: updated,
          ...(updateAvailability ? { enabled: hasEnabled ? (hadEnabled ? owner.enabled : true) : false } : {}),
        }),
      );
    }
  }
  function editFleetLabel(identity: string, members: ReturnType<typeof fleetMembers>): void {
    const { body, status, close } = openModal('Edit account label');
    body.append(
      element(
        'p',
        'agy-muted',
        `Update the label for ${identity}. Use a model pool's account editor to change its credentials or project.`,
      ),
    );
    const label = field(body, 'Account label', 'agy-fleet-account-label', members[0]?.account.label || '');
    body.append(
      button(
        'Save account label',
        async () => {
          await runFleetAction(() =>
            updateFleetAccounts(members, (account) => ({ ...account, label: label.value.trim() })),
          );
          close();
        },
        status,
        true,
      ),
      button('Cancel', close),
    );
  }
  function removeFleetMemberships(identity: string, members: ReturnType<typeof fleetMembers>): void {
    const { body, status, close } = openModal('Remove account from fleet');
    body.append(
      element(
        'p',
        '',
        `Remove ${identity} from ${members.length} assigned model pool${members.length === 1 ? '' : 's'}?`,
      ),
      element(
        'p',
        'agy-muted',
        'Model definitions and other accounts are preserved. Pools without enabled accounts will be disabled.',
      ),
    );
    body.append(
      button(
        'Remove from all pools',
        async () => {
          await runFleetAction(async () => {
            for (const { owner, account } of members) {
              requireSuccess(
                await ipcRenderer.invoke('storage:google-remove-account', {
                  modelName: owner.name,
                  accountId: account.id,
                }),
              );
            }
          });
          close();
        },
        status,
      ),
      button('Cancel', close),
    );
  }
  function relativeQuotaReset(value: string): string {
    const diff = Date.parse(value) - Date.now();
    if (!Number.isFinite(diff)) return '';
    if (diff <= 0) return 'Reset due · refresh quota';
    const minutes = Math.ceil(diff / 60_000);
    if (minutes >= 1440) return `Resets in ${Math.floor(minutes / 1440)}d ${Math.floor((minutes % 1440) / 60)}h`;
    if (minutes >= 60) return `Resets in ${Math.floor(minutes / 60)}h ${minutes % 60}m`;
    return `Resets in ${minutes}m`;
  }
  function renderPoolQuota(quota: HTMLElement, cached: ReturnType<typeof quotaCache.get>): void {
    if (cached?.quota?.planTier) {
      const tier = cached.quota.planTier;
      quota.append(element('span', `agy-pool-badge${/\bpro\b/i.test(tier) ? ' agy-plan-pro' : ''}`, tier));
    }
    if (cached?.error) {
      quota.append(element('div', 'agy-status agy-error', cached.error));
      return;
    }
    if (!cached) {
      quota.append(element('span', 'agy-muted', 'Loading quota…'));
      return;
    }
    // The flat snapshot contains every parsed bucket, including groups. Never
    // deduplicate across projects, model pools, or distinct model buckets.
    const buckets = cached.quota?.buckets || [];
    if (!buckets.length) {
      quota.append(element('span', 'agy-muted', 'Quota unavailable — Google returned no buckets.'));
      return;
    }
    const groups = new Map<string, QuotaBucket[]>();
    for (const bucket of buckets) {
      const title = bucket.groupName || 'Reported quota';
      groups.set(title, [...(groups.get(title) || []), bucket]);
    }
    for (const [title, buckets] of groups) {
      const group = element('div', 'agy-quota-group');
      group.append(element('div', 'agy-quota-group-title', title));
      for (const bucket of buckets) {
        const block = element('div', 'agy-quota-bucket');
        const fraction = bucket.remainingFraction;
        const known = typeof fraction === 'number' && Number.isFinite(fraction);
        block.dataset.exhausted = String(known && fraction <= 0);
        const title =
          bucket.displayName ||
          ({ weekly: 'Weekly limit', five_hour: 'Five-hour limit', daily: 'Daily limit' } as Record<string, string>)[
            bucket.id
          ] ||
          bucket.id;
        const heading = element('div', 'agy-quota-heading');
        heading.append(
          element('span', 'agy-muted', title),
          element(
            'span',
            'agy-quota-value',
            known ? `${Math.round(Math.max(0, Math.min(1, fraction)) * 100)}% remaining` : 'Remaining quota unknown',
          ),
        );
        block.append(heading);
        if (known) {
          const progress = element('progress');
          progress.max = 1;
          progress.value = Math.max(0, Math.min(1, fraction));
          progress.setAttribute('aria-label', `${bucket.groupName || ''} ${title} remaining quota`.trim());
          block.append(progress);
        }
        if (bucket.resetTime) {
          const text = relativeQuotaReset(bucket.resetTime);
          if (text) {
            const reset = element('div', 'agy-quota-reset', text);
            reset.title = new Date(bucket.resetTime).toLocaleString();
            block.append(reset);
          }
        }
        group.append(block);
      }
      quota.append(group);
    }
  }
  async function refreshFleetQuotas(force = false): Promise<void> {
    if (fleetRefreshing || fleetBusy) return;
    const container = document.getElementById('agy-google-account-pool-section');
    if (!container?.isConnected || container.hidden) return;
    const members = fleetMembers(modelList).filter(
      ({ owner, account }) => force || Date.now() - (quotaCache.get(quotaKey(owner, account))?.at || 0) >= 120_000,
    );
    if (!members.length) return;
    const epoch = fleetEpoch;
    fleetRefreshing = true;
    renderGoogleFleet();
    try {
      // A small sequential queue avoids a login or quota request burst on large fleets.
      for (const { account, owner } of members) {
        if (!container.isConnected || fleetEpoch !== epoch || fleetBusy) break;
        const key = quotaKey(owner, account);
        if (!force && Date.now() - (quotaCache.get(key)?.at || 0) < 120_000) continue;
        try {
          const result = (await ipcRenderer.invoke('storage:google-test-account', {
            modelName: owner.name,
            accountId: account.id,
          })) as ActionResult & { quota?: AccountQuota };
          requireSuccess(result);
          if (fleetEpoch === epoch) quotaCache.set(key, { quota: result.quota, at: Date.now() });
        } catch (error) {
          if (fleetEpoch === epoch)
            quotaCache.set(key, { error: error instanceof Error ? error.message : String(error), at: Date.now() });
        }
      }
    } finally {
      fleetRefreshing = false;
      if (container.isConnected) renderGoogleFleet();
      if (fleetEpoch !== epoch) void refreshFleetQuotas();
    }
  }
  function renderGoogleFleet(): void {
    const container = document.getElementById('agy-google-account-pool-section');
    if (!container) return;
    const restoreScroll = captureScrollPosition(container);
    const rows = fleetAccounts(modelList);
    const hasGoogleModels = modelList.some((model) => model.provider === 'google-cloudcode');
    container.hidden = !hasGoogleModels;
    if (!hasGoogleModels) {
      container.replaceChildren();
      restoreScroll();
      return;
    }
    const keys = new Set(fleetMembers(modelList).map(({ account, owner }) => quotaKey(owner, account)));
    for (const key of quotaCache.keys()) if (!keys.has(key)) quotaCache.delete(key);
    const header = element('div', 'agy-toolbar');
    const collapse = button(
      `${fleetCollapsed ? '▸' : '▾'} Google account fleet · ${rows.length} account${rows.length === 1 ? '' : 's'}`,
      () => {
        fleetCollapsed = !fleetCollapsed;
        try {
          localStorage.setItem('agy_google_fleet_collapsed', String(fleetCollapsed));
        } catch {}
        renderGoogleFleet();
        document.getElementById('agy-fleet-collapse')?.focus({ preventScroll: true });
      },
    );
    collapse.id = 'agy-fleet-collapse';
    collapse.setAttribute('aria-expanded', String(!fleetCollapsed));
    collapse.setAttribute('aria-controls', 'agy-fleet-details');
    header.append(collapse);
    const actions = element('div', 'agy-actions');
    const targetPool = element('select');
    targetPool.id = 'agy-fleet-target-pool';
    targetPool.setAttribute('aria-label', 'Pool for new Google account');
    for (const model of modelList.filter((model) => model.provider === 'google-cloudcode')) {
      const option = element('option', '', model.displayName || model.name);
      option.value = model.name;
      targetPool.append(option);
    }
    if (Array.from(targetPool.options).some((option) => option.value === fleetTargetPool))
      targetPool.value = fleetTargetPool;
    targetPool.onchange = () => {
      fleetTargetPool = targetPool.value;
    };
    actions.append(targetPool);
    const add = button('+ Add Account', () => connectFleetAccount(targetPool.value));
    add.id = 'agy-pool-add-account-btn';
    const refresh = button(fleetRefreshing ? 'Refreshing quotas…' : 'Refresh quotas', () => refreshFleetQuotas(true));
    refresh.id = 'agy-fleet-refresh';
    refresh.disabled = fleetRefreshing;
    actions.append(add, refresh);
    header.append(actions);
    const wrap = element('div', 'agy-fleet-details');
    wrap.id = 'agy-fleet-details';
    wrap.hidden = fleetCollapsed;
    const fallback = element('label', 'agy-fleet-fallback');
    const fallbackInput = element('input');
    fallbackInput.type = 'checkbox';
    fallbackInput.id = 'agy-fleet-native-failover';
    const googleModels = modelList.filter((model) => model.provider === 'google-cloudcode');
    const enabledFallbacks = googleModels.filter(
      (model) => (model.googlePool as { nativeFailoverEnabled?: boolean } | undefined)?.nativeFailoverEnabled === true,
    ).length;
    fallbackInput.checked = enabledFallbacks > 0;
    fallbackInput.indeterminate = enabledFallbacks > 0 && enabledFallbacks < googleModels.length;
    fallback.append(
      fallbackInput,
      element('span', '', 'Native Google request fallback'),
      element(
        'span',
        'agy-muted',
        fallbackInput.indeterminate ? 'Some pools enabled' : fallbackInput.checked ? 'Enabled' : 'Disabled',
      ),
    );
    fallbackInput.addEventListener('change', async () => {
      const enabled = fallbackInput.checked;
      try {
        await runFleetAction(async () => {
          for (const model of await storageAPI.getCustomModels()) {
            if (model.provider !== 'google-cloudcode') continue;
            requireSuccess(
              await storageAPI.saveCustomModel({
                ...model,
                googlePool: { ...((model.googlePool as object) || {}), nativeFailoverEnabled: enabled },
              }),
            );
          }
        });
      } catch {
        /* runFleetAction displays the persisted result and error. */
      }
    });
    wrap.append(
      fallback,
      element(
        'p',
        'agy-muted',
        'Each model pool keeps its own credentials, project and reported quotas. Preferred accounts are used when eligible; unknown limits are not available credit.',
      ),
    );
    const table = element('table', 'agy-fleet-table');
    table.setAttribute('aria-label', 'Google account fleet');
    const tbody = element('tbody');
    for (const { identity: accountIdentity, members } of rows) {
      const row = element('tr');
      row.dataset.accountIdentity = accountIdentity;
      const cell = element('td');
      const card = element('article', 'agy-fleet-card');
      const cardHeader = element('div', 'agy-fleet-card-header');
      const identity = element('div');
      identity.append(
        element('div', 'agy-fleet-label', accountIdentity),
        element('div', 'agy-muted', `${members.length} model pool${members.length === 1 ? '' : 's'}`),
      );
      const labels = [
        ...new Set(
          members
            .map(({ account }) => account.label?.trim())
            .filter((label): label is string => !!label && label !== accountIdentity),
        ),
      ];
      if (labels.length) identity.append(element('div', 'agy-muted', labels.join(' · ')));
      const activeCount = members.filter(({ account }) => account.enabled !== false).length;
      identity.append(
        element(
          'span',
          `agy-fleet-account-state agy-pool-badge${activeCount === 0 ? ' agy-pool-disabled' : ''}`,
          activeCount === 0 ? 'Disabled' : activeCount === members.length ? 'Enabled' : 'Partially enabled',
        ),
      );
      const accountActions = element('div', 'agy-actions agy-fleet-account-actions');
      accountActions.append(
        button(activeCount ? 'Disable account' : 'Enable account', async () => {
          await runFleetAction(() =>
            updateFleetAccounts(members, (account) => ({ ...account, enabled: activeCount === 0 }), true),
          );
        }),
        button('Edit label', () => editFleetLabel(accountIdentity, members)),
        button('Remove from fleet', () => removeFleetMemberships(accountIdentity, members)),
      );
      cardHeader.append(identity, accountActions);
      card.append(cardHeader);
      const pools = element('div', 'agy-fleet-pools');
      for (const { account, owner } of members) {
        const cached = quotaCache.get(quotaKey(owner, account));
        const pool = element('section', 'agy-fleet-pool');
        pool.setAttribute('role', 'group');
        pool.setAttribute('aria-label', `${owner.displayName || owner.name} account ${account.id}`);
        pool.dataset.modelName = owner.name;
        pool.dataset.accountId = account.id;
        const poolHeading = element('div', 'agy-group-heading');
        const poolIdentity = element('div');
        poolIdentity.append(
          element('h3', '', owner.displayName || owner.name),
          element(
            'div',
            'agy-muted',
            [owner.name, `Account: ${account.id}`, account.project ? `Project: ${account.project}` : '']
              .filter(Boolean)
              .join(' · '),
          ),
        );
        const preferred =
          (owner.googlePool as { preferredAccountId?: string } | undefined)?.preferredAccountId === account.id;
        const enabled = owner.enabled !== false && account.enabled !== false;
        poolHeading.append(
          poolIdentity,
          element(
            'span',
            `agy-pool-badge${preferred ? ' agy-pool-preferred' : ''}`,
            !enabled ? 'Disabled' : preferred ? 'Preferred' : 'Automatic',
          ),
        );
        pool.append(poolHeading);
        const quota = element('div', 'agy-fleet-quotas');
        renderPoolQuota(quota, cached);
        const rowActions = element('div', 'agy-actions');
        const choose = button(preferred ? 'Automatic' : 'Use preferred', async () => {
          await runFleetAction(async () => {
            requireSuccess(
              await ipcRenderer.invoke('storage:google-select-account', {
                modelName: owner.name,
                ...(preferred ? {} : { accountId: account.id }),
              }),
            );
          });
        });
        choose.disabled = !enabled;
        rowActions.append(
          choose,
          account.authMode === 'antigravity'
            ? button('Reconnect', () => connectFleetAccount(owner.name, account.id))
            : button('Edit account', () => openModelModal(owner)),
          button('Remove', () => removeFleetAccount(account, owner.name)),
        );
        pool.append(quota, rowActions);
        pools.append(pool);
      }
      card.append(pools);
      cell.append(card);
      row.append(cell);
      tbody.append(row);
    }
    table.append(tbody);
    wrap.append(table);
    const status = statusNode();
    setStatus(status, fleetError || (fleetRefreshing ? 'Checking each model pool’s quota…' : ''), !!fleetError);
    container.setAttribute('aria-busy', String(fleetBusy || fleetRefreshing));
    container.replaceChildren(header, status, wrap);
    if (fleetBusy) {
      for (const control of container.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLSelectElement>(
        'button,input,select',
      )) {
        if (control !== collapse) control.disabled = true;
      }
    }
    restoreScroll();
  }

  let omniQuotaSnapshot: OmniSwarmQuotaSnapshot | null = null;
  let omniQuotaRefreshing = false;
  function formatSyncedAgo(syncedAtSec: number | undefined): string {
    if (!syncedAtSec || syncedAtSec <= 0) return '';
    const diffSec = Math.max(0, Math.floor(Date.now() / 1000) - syncedAtSec);
    if (diffSec < 10) return 'Live · just now';
    if (diffSec < 60) return `Live · ${diffSec}s ago`;
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return `Synced ${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    return `Synced ${hrs}h ago`;
  }
  function formatOmniResetSentence(iso: string | undefined, windowLabel: string): string {
    if (!iso) return '';
    const diffMs = new Date(iso).getTime() - Date.now();
    if (!Number.isFinite(diffMs)) return '';
    if (diffMs <= 0) return `Refresh due — click Refresh to update your ${windowLabel} limit.`;
    const totalMinutes = Math.max(1, Math.round(diffMs / 60_000));
    const days = Math.floor(totalMinutes / (60 * 24));
    const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
    const minutes = totalMinutes % 60;
    const parts: string[] = [];
    if (days > 0) parts.push(`${days} ${days === 1 ? 'day' : 'days'}`);
    if (hours > 0) parts.push(`${hours} ${hours === 1 ? 'hour' : 'hours'}`);
    if (!days && minutes > 0) parts.push(`${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`);
    return `You have used some of your ${windowLabel} limit, it will fully refresh in ${parts.join(', ')}.`;
  }
  function createOmniRing(remainingPct: number): SVGSVGElement {
    const ns = 'http://www.w3.org/2000/svg';
    const clamped = Math.max(0, Math.min(100, remainingPct));
    const radius = 10;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference * (1 - clamped / 100);
    const color = clamped <= 10 ? 'var(--agy-err)' : clamped <= 25 ? 'var(--agy-warn)' : 'var(--agy-ok)';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 26 26');
    svg.setAttribute('class', 'agy-omni-ring');
    svg.setAttribute('aria-hidden', 'true');
    const track = document.createElementNS(ns, 'circle');
    track.setAttribute('cx', '13');
    track.setAttribute('cy', '13');
    track.setAttribute('r', String(radius));
    track.setAttribute('fill', 'none');
    track.setAttribute('stroke', 'var(--agy-ring-track)');
    track.setAttribute('stroke-width', '3');
    const arc = document.createElementNS(ns, 'circle');
    arc.setAttribute('cx', '13');
    arc.setAttribute('cy', '13');
    arc.setAttribute('r', String(radius));
    arc.setAttribute('fill', 'none');
    arc.setAttribute('stroke', color);
    arc.setAttribute('stroke-width', '3');
    arc.setAttribute('stroke-linecap', 'round');
    arc.setAttribute('stroke-dasharray', String(circumference));
    arc.setAttribute('stroke-dashoffset', String(offset));
    svg.append(track, arc);
    return svg;
  }
  function renderOmniQuotaMeter(
    parent: HTMLElement,
    title: string,
    usedPct: number,
    windowLabel: string,
    resetIso?: string,
    remRaw?: string,
  ): void {
    const remainingPct = Math.max(0, Math.min(100, Math.round(100 - usedPct)));
    const row = element('div', 'agy-omni-limit-row');
    const left = element('div');
    left.append(element('div', 'agy-omni-limit-title', title));
    const subParts: string[] = [];
    const resetSentence = formatOmniResetSentence(resetIso, windowLabel);
    if (resetSentence) subParts.push(resetSentence);
    else if (usedPct > 0) subParts.push(`Used ${usedPct}% of your ${windowLabel} limit.`);
    if (remRaw) subParts.push(`Remaining: ${remRaw}`);
    if (subParts.length) left.append(element('div', 'agy-muted', subParts.join(' ')));
    const right = element('div', 'agy-omni-limit-right');
    right.append(element('span', 'agy-omni-limit-pct', `${remainingPct}%`), createOmniRing(remainingPct));
    row.append(left, right);
    parent.append(row);
  }
  function formatOmniAccountName(label?: string, email?: string, id?: string, maxLen = 28): { display: string; full: string } {
    const full = String(label || email || id || 'Gemini Account').trim();
    if (full.length <= maxLen) return { display: full, full };
    const at = full.indexOf('@');
    if (at > 0 && at < full.length - 1) {
      const domain = full.slice(at);
      const keepLocal = Math.max(4, maxLen - domain.length - 1);
      if (keepLocal + 1 + domain.length <= maxLen) {
        return { display: `${full.slice(0, keepLocal)}…${domain}`, full };
      }
    }
    return { display: `${full.slice(0, Math.max(6, maxLen - 1)).trimEnd()}…`, full };
  }
  function normalizeOmniTier(
    quotaTier?: string,
    accountTier?: string,
    fallbackLabel?: string,
  ): 'Free' | 'Plus' | 'Pro' | 'Ultra' {
    const matchExplicit = (value?: string): 'Free' | 'Plus' | 'Pro' | 'Ultra' | null => {
      const s = String(value || '').trim().toLowerCase();
      if (!s) return null;
      if (s.includes('ultra') || s === 'ai_ultra') return 'Ultra';
      if (s.includes('pro') || s === 'ai_pro' || s === 'advanced') return 'Pro';
      if (s.includes('plus')) return 'Plus';
      if (s.includes('free')) return 'Free';
      return null;
    };
    const explicit = matchExplicit(quotaTier) || matchExplicit(accountTier);
    if (explicit) return explicit;
    const raw = String(quotaTier || accountTier || '').trim().toLowerCase();
    if (raw === 'tier2' || raw === 'tier_2') return 'Ultra';
    if (raw === 'tier1' || raw === 'tier_1') return matchExplicit(fallbackLabel) || 'Pro';
    if (raw === 'tier0' || raw === 'tier_0' || raw === 'standard') return 'Free';
    return matchExplicit(fallbackLabel) || 'Free';
  }
  function createOmniAccountNameEl(label?: string, email?: string, id?: string): HTMLElement {
    const { display, full } = formatOmniAccountName(label, email, id);
    const el = element('strong', 'agy-omni-acc-name', display);
    if (display !== full) el.title = full;
    return el;
  }
  function createOmniTierBadge(
    quotaTier?: string,
    accountTier?: string,
    fallbackLabel?: string,
  ): HTMLElement {
    const label = normalizeOmniTier(quotaTier, accountTier, fallbackLabel);
    const tone = label === 'Pro' || label === 'Ultra' ? 'ok' : label === 'Plus' ? 'accent' : 'neutral';
    const cls = tone === 'neutral' ? 'agy-pool-badge agy-omni-tier-badge' : `agy-pool-badge agy-omni-badge-${tone} agy-omni-tier-badge`;
    return element('span', cls, label);
  }
  function populateOmniQuotaContainer(container: HTMLElement): void {
    const hasOmni = modelList.some(isOmniSwarmModel);
    container.hidden = !hasOmni;
    if (!hasOmni) return;
    syncAgyTheme();
    const header = element('div', 'agy-toolbar');
    const titleWrap = element('div');
    titleWrap.style.display = 'flex';
    titleWrap.style.alignItems = 'center';
    titleWrap.append(createOmniSwarmLogo(18), element('h3', '', 'OmniSwarm Models'));
    const rightCtrl = element('div');
    rightCtrl.style.display = 'flex';
    rightCtrl.style.alignItems = 'center';
    rightCtrl.style.gap = '8px';
    const topSynced = formatSyncedAgo(omniQuotaSnapshot?.synced_at);
    if (topSynced && !omniQuotaRefreshing) {
      rightCtrl.append(element('span', 'agy-muted', topSynced));
    }
    const refreshBtn = button(omniQuotaRefreshing ? 'Refreshing…' : 'Refresh', () => {
      void refreshOmniSwarmQuota(true);
    });
    refreshBtn.disabled = omniQuotaRefreshing;
    rightCtrl.append(refreshBtn);
    header.append(titleWrap, rightCtrl);
    const frag = document.createDocumentFragment();
    frag.append(header);
    const snap = omniQuotaSnapshot;
    if (!snap) {
      frag.append(element('div', 'agy-muted', omniQuotaRefreshing ? 'Fetching live OmniSwarm quota…' : 'Click Refresh to check live weekly and five-hour limits.'));
    } else if (!snap.ok) {
      frag.append(element('div', 'agy-status agy-error', snap.error || 'Could not load OmniSwarm quota.'));
    } else if (!snap.accounts?.length) {
      frag.append(element('div', 'agy-muted', 'No accounts registered in OmniSwarm.'));
    } else {
      for (const acc of snap.accounts) {
        const card = element('div', 'agy-omni-quota-acc');
        const head = element('div', 'agy-omni-quota-acc-head');
        head.append(
          createOmniAccountNameEl(acc.label, undefined, acc.id),
          createOmniTierBadge(acc.realtime_quota?.subscription_tier, acc.tier, acc.label),
        );
        card.append(head);
        const rq = acc.realtime_quota;
        const hasWk = typeof rq?.weekly_pct === 'number';
        const has5h = typeof rq?.five_hourly_pct === 'number';
        if (hasWk || has5h) {
          if (hasWk) {
            renderOmniQuotaMeter(
              card,
              'Weekly Limit Remaining',
              rq!.weekly_pct!,
              'weekly',
              rq!.weekly_resets_at,
              rq!.weekly_remaining,
            );
          }
          if (has5h) {
            renderOmniQuotaMeter(
              card,
              'Five Hour Limit Remaining',
              rq!.five_hourly_pct!,
              '5-hour',
              rq!.five_hourly_resets_at,
              rq!.five_hourly_remaining,
            );
          }
        } else {
          const emptyRow = element('div', 'agy-omni-limit-row');
          emptyRow.append(
            element(
              'div',
              'agy-muted',
              rq?.error || 'Live quota is syncing from Google Gemini — click Refresh if it stays empty.',
            ),
          );
          card.append(emptyRow);
        }
        frag.append(card);
      }
    }
    container.replaceChildren(frag);
  }
  function renderOmniSwarmQuota(): void {
    if (typeof document === 'undefined' || !document) return;
    const modelsCard = document.getElementById('agy-omniswarm-quota-section');
    if (modelsCard) populateOmniQuotaContainer(modelsCard);
    const usageCard = document.getElementById('agy-omniswarm-usage-section');
    if (usageCard) populateOmniQuotaContainer(usageCard);
  }
  async function refreshOmniSwarmQuota(force = false): Promise<void> {
    if (omniQuotaRefreshing || typeof document === 'undefined' || !document) return;
    const hasMounted =
      Boolean(document.getElementById('agy-omniswarm-quota-section')?.isConnected) ||
      Boolean(document.getElementById('agy-omniswarm-usage-section')?.isConnected);
    if (!force && !hasMounted) return;
    if (!modelList.length) {
      try {
        modelList = await storageAPI.getCustomModels();
      } catch {}
    }
    if (typeof document === 'undefined' || !document) return;
    if (!modelList.some(isOmniSwarmModel)) {
      renderOmniSwarmQuota();
      return;
    }
    omniQuotaRefreshing = true;
    renderOmniSwarmQuota();
    try {
      const result = (await ipcRenderer.invoke('storage:get-omniswarm-quota', {
        refresh: force,
      })) as OmniSwarmQuotaSnapshot;
      omniQuotaSnapshot = result;
    } catch (error) {
      omniQuotaSnapshot = { ok: false, error: error instanceof Error ? error.message : 'Gagal membaca kuota OmniSwarm.' };
    } finally {
      omniQuotaRefreshing = false;
      if (typeof document !== 'undefined' && document) renderOmniSwarmQuota();
    }
  }
  async function renderCustomModelsList(): Promise<void> {
    const target = document.getElementById('agy-custom-models-content');
    if (!target) return;
    const version = ++renderVersion;
    try {
      const models = await storageAPI.getCustomModels();
      if (version !== renderVersion || !target.isConnected) return;
      const restoreScroll = captureScrollPosition(target);
      modelList = models;
      renderGoogleFleet();
      void refreshFleetQuotas();
      renderOmniSwarmQuota();
      void refreshOmniSwarmQuota();
      const content = document.createDocumentFragment();
      const groups = new Map<string, CustomModelEntry[]>();
      for (const model of models) {
        if (
          searchTerm &&
          !`${model.displayName} ${model.name} ${model.externalModelName} ${model.provider}`
            .toLowerCase()
            .includes(searchTerm)
        )
          continue;
        const key = `${model.provider}\n${model.apiUrl}`;
        groups.set(key, [...(groups.get(key) || []), model]);
      }
      if (!groups.size)
        content.append(
          element(
            'p',
            'agy-muted',
            models.length
              ? 'No models match this search.'
              : 'Add a provider model, discover a local server, or import a configuration to get started.',
          ),
        );
      for (const models of groups.values()) {
        const first = models[0];
        const group = element('section', 'agy-group');
        const header = element('div', 'agy-group-heading');
        const heading = element('div');
        const groupTitle = element('h3');
        groupTitle.style.display = 'flex';
        groupTitle.style.alignItems = 'center';
        if (models.some(isOmniSwarmModel)) groupTitle.append(createOmniSwarmLogo(16));
        groupTitle.append(
          document.createTextNode(
            `${first.provider} · ${models.filter((model) => model.enabled !== false).length}/${models.length} enabled`,
          ),
        );
        heading.append(groupTitle, element('div', 'agy-muted', first.apiUrl));
        const groupStatus = statusNode();
        const actions = element('div', 'agy-actions');
        actions.append(button('Discover models', () => openModelModal(first, 'discover'), groupStatus));
        const allEnabled = models.every((model) => model.enabled !== false);
        actions.append(
          button(
            allEnabled ? 'Disable group' : 'Enable group',
            async () => {
              for (const model of models)
                requireSuccess(await storageAPI.saveCustomModel({ ...model, enabled: !allEnabled }));
              await modelsChanged();
            },
            groupStatus,
          ),
        );
        header.append(heading, actions);
        group.append(header, groupStatus);
        for (const model of models) {
          const row = element('div', 'agy-row');
          row.dataset.modelName = model.name;
          row.dataset.enabled = String(model.enabled !== false);
          const info = element('div', 'agy-row-info');
          info.append(
            element('strong', '', model.displayName || model.name),
            element('div', 'agy-muted', model.externalModelName),
          );
          if (model.nativePickerAvailable === false)
            info.append(
              element(
                'div',
                'agy-muted',
                typeof model.nativePickerError === 'string'
                  ? model.nativePickerError
                  : 'Not currently available in the native model picker. Direct API access remains available.',
              ),
            );
          const rowStatus = statusNode();
          info.append(rowStatus);
          const actions = element('div', 'agy-actions');
          actions.append(
            button(
              model.enabled === false ? 'Enable' : 'Disable',
              async () => {
                requireSuccess(await storageAPI.saveCustomModel({ ...model, enabled: model.enabled === false }));
                await modelsChanged();
              },
              rowStatus,
            ),
            button(
              'Test',
              async () => {
                setStatus(rowStatus, 'Testing…');
                const result = requireSuccess(await storageAPI.testModelConnection(model));
                setStatus(rowStatus, result.message || 'Connection successful.');
              },
              rowStatus,
            ),
            button('Test generation', () => openGenerationTest(model), rowStatus),
            button('Edit', () => openModelModal(model, 'edit'), rowStatus),
            button('Duplicate', () => openModelModal(model, 'duplicate'), rowStatus),
            ...(model.supportsThinking === false
              ? []
              : [
                  button(
                    'Effort variants',
                    () => {
                      const { body, status, close } = openModal('Create reasoning variants');
                      body.append(
                        element(
                          'p',
                          'agy-muted',
                          'Creates three copies with low, medium and high reasoning effort. The provider must support reasoning. For Google and Anthropic formats the thinking budgets are 1,024 / 4,096 / 8,192 tokens; output limits increase if needed to fit the budget. Existing models and credentials are preserved.',
                        ),
                      );
                      body.append(
                        button(
                          'Create three variants',
                          async () => {
                            requireSuccess(await ipcRenderer.invoke('storage:create-effort-variants', model.name));
                            close();
                            await modelsChanged();
                          },
                          status,
                          true,
                        ),
                      );
                    },
                    rowStatus,
                  ),
                ]),
            button('Delete', () => openDeleteModelModal(model), rowStatus),
          );
          row.append(info, actions);
          group.append(row);
        }
        content.append(group);
      }
      target.replaceChildren(content);
      restoreScroll();
    } catch (error) {
      setStatus(target, error instanceof Error ? error.message : 'Could not load custom models.', true);
    }
  }

  async function openModelModal(
    existing?: CustomModelEntry,
    mode: 'edit' | 'duplicate' | 'discover' = 'edit',
  ): Promise<void> {
    const { body, status, close } = openModal(
      mode === 'duplicate'
        ? 'Duplicate model'
        : mode === 'discover'
          ? 'Discover provider models'
          : existing
            ? 'Edit model'
            : 'Add custom model',
    );
    try {
      const presets = await storageAPI.getPresets();
      if (!body.isConnected) return;
      const providers = [...presets];
      if (existing && !providers.some((preset) => preset.id === existing.provider))
        providers.push({
          id: existing.provider,
          label: existing.provider,
          defaultUrl: existing.apiUrl,
          apiFormat: existing.apiFormat || 'openai',
          keyRequired: false,
        });
      if (!providers.length) throw new Error('Provider presets are unavailable. Close this dialog and try again.');
      const provider = selectField(
        body,
        'Provider',
        'agy-provider',
        providers.map((preset) => [preset.id, preset.label]),
        existing?.provider || providers[0].id,
      );
      const preset = () => providers.find((value) => value.id === provider.value) || providers[0];
      const apiUrl = field(body, 'API URL', 'agy-api-url', existing?.apiUrl || preset().defaultUrl, 'url');
      const workersHint = element(
        'p',
        'agy-muted',
        'Cloudflare: replace ACCOUNT_ID in the API URL with your 32-character Account ID. Use the Workers AI API token template, or keep your existing authentication headers. Model discovery verifies catalog access; generation is not tested.',
      );
      body.append(workersHint);
      function workersConnection(): boolean {
        if (provider.value === 'workers-ai') return true;
        try {
          const url = new URL(apiUrl.value);
          return url.origin === 'https://api.cloudflare.com' && /^\/client\/v4\/accounts\//.test(url.pathname);
        } catch {
          return false;
        }
      }
      const updateWorkersHint = () => {
        workersHint.hidden = !workersConnection();
      };
      apiUrl.addEventListener('input', updateWorkersHint);
      updateWorkersHint();
      const apiKey = field(
        body,
        'API key',
        'agy-api-key',
        existing?.apiKey === 'none' ? '' : existing?.apiKey || '',
        'password',
      );
      apiKey.placeholder = preset().keyRequired ? 'Enter provider API key' : 'Optional for local servers';
      const opencodeAuth = selectField(
        body,
        'OpenCode authentication',
        'agy-opencode-auth',
        [
          ['auth', 'API key'],
          ['noAuth', 'Keyless request'],
        ],
        existing?.apiKey && existing.apiKey !== 'none' ? 'auth' : 'noAuth',
      );
      const opencodeHint = element(
        'p',
        'agy-muted',
        'OpenCode may restrict keyless free models to its own app. If the service rejects this client, add an API key or choose another model/provider.',
      );
      body.append(opencodeHint);
      const isOpencode = () =>
        ['opencode', 'zen'].includes(provider.value) ||
        (() => {
          try {
            const url = new URL(apiUrl.value);
            return url.origin === 'https://opencode.ai' && !/\/(?:zen|inference)\/go\//.test(url.pathname);
          } catch {
            return false;
          }
        })();
      const keylessOpencode = () => isOpencode() && opencodeAuth.value === 'noAuth';
      const updateOpencodeAuth = () => {
        opencodeAuth.closest('label')!.hidden = !isOpencode();
        opencodeHint.hidden = !isOpencode();
        apiKey.closest('label')!.hidden = provider.value === 'google-cloudcode' || keylessOpencode();
      };
      opencodeAuth.addEventListener('change', updateOpencodeAuth);
      apiUrl.addEventListener('input', updateOpencodeAuth);
      updateOpencodeAuth();
      const apiFormat = selectField(
        body,
        'API format',
        'agy-api-format',
        [
          ['openai', 'OpenAI compatible'],
          ['responses', 'OpenAI Responses'],
          ['anthropic', 'Anthropic Messages'],
          ['google', 'Google Gemini'],
        ],
        existing?.apiFormat || preset().apiFormat,
      );
      const grid = element('div', 'agy-grid');
      const modelId = field(
        grid,
        'Provider model ID',
        'agy-model-id',
        mode === 'discover' ? '' : existing?.externalModelName || '',
      );
      const displayName = field(
        grid,
        'Display name',
        'agy-display-name',
        mode === 'duplicate'
          ? `${existing?.displayName || existing?.externalModelName || ''} copy`
          : mode === 'discover'
            ? ''
            : existing?.displayName || '',
      );
      body.append(grid);
      const name = field(
        body,
        'Configuration name (unique)',
        'agy-model-name',
        mode === 'duplicate' ? uniqueName(`${existing?.name}-copy`) : mode === 'discover' ? '' : existing?.name || '',
      );
      name.placeholder = 'Generated from provider and model ID when left blank';
      const description = field(body, 'Description', 'agy-description', String(existing?.description || ''));
      const googleConfig = element('div');
      googleConfig.id = 'agy-google-account-config';
      const googleProject = field(
        googleConfig,
        'Default Cloud Code project (optional)',
        'agy-google-project',
        String(existing?.googleProject || ''),
      );
      const initialPool = existing?.googlePool as
        | {
            strategy?: string;
            maxConcurrency?: number;
            cooldownMs?: number;
            preferredAccountId?: string;
            nativeFailoverEnabled?: boolean;
          }
        | undefined;
      const poolGrid = element('div', 'agy-grid');
      const poolStrategy = selectField(
        poolGrid,
        'Account selection',
        'agy-google-pool-strategy',
        [
          ['round-robin', 'Round robin'],
          ['least-loaded', 'Least loaded'],
          ['quota', 'Remaining quota'],
          ['adaptive', 'Adaptive health and load'],
        ],
        initialPool?.strategy || 'least-loaded',
      );
      const poolConcurrency = field(
        poolGrid,
        'Maximum requests per account',
        'agy-google-pool-concurrency',
        String(initialPool?.maxConcurrency || 2),
        'number',
      );
      const poolCooldown = field(
        poolGrid,
        'Account cooldown (milliseconds)',
        'agy-google-pool-cooldown',
        String(initialPool?.cooldownMs || 60000),
        'number',
      );
      const nativeFailover = selectField(
        poolGrid,
        'Native Google request fallback',
        'agy-google-native-failover',
        [
          ['false', 'Off'],
          ['true', 'Use this pool for matching native models'],
        ],
        String(initialPool?.nativeFailoverEnabled === true),
      );
      googleConfig.append(poolGrid);
      googleConfig.append(
        element(
          'p',
          'agy-muted',
          'Optional fallback uses this saved Google account pool only when a native request for the exact provider model fails. It does not change your signed-in IDE account.',
        ),
      );
      const readAccounts = createGoogleAccountPanel(
        googleConfig,
        Array.isArray(existing?.googleAccounts) ? (existing.googleAccounts as GoogleAccountEntry[]) : [],
        existing?.name,
      );
      const updateGoogleVisibility = () => {
        const isGoogle = provider.value === 'google-cloudcode';
        googleConfig.hidden = !isGoogle;
        updateOpencodeAuth();
        apiFormat.closest('label')!.hidden = isGoogle;
      };
      updateGoogleVisibility();
      body.append(googleConfig);
      const advanced = element('details');
      advanced.append(element('summary', '', 'Advanced settings'));
      const advancedGrid = element('div', 'agy-grid');
      const effort = selectField(
        advancedGrid,
        'Reasoning effort',
        'agy-reasoning-effort',
        ['', 'none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'].map((value) => [
          value,
          value || 'Provider default',
        ]),
        String(existing?.reasoningEffort || ''),
      );
      const thinking = field(
        advancedGrid,
        'Thinking budget (tokens)',
        'agy-thinking-budget',
        existing?.thinkingBudget != null ? String(existing.thinkingBudget) : '',
        'number',
      );
      const compactionEffort = selectField(
        advancedGrid,
        'Compaction reasoning effort',
        'agy-compaction-effort',
        ['', 'none', 'minimal', 'low', 'medium', 'high', 'xhigh'].map((value) => [
          value,
          value || 'Use normal model settings',
        ]),
        String(existing?.compactionReasoningEffort || ''),
      );
      advancedGrid.append(
        element(
          'p',
          'agy-muted',
          'Only recognized IDE continuation summaries use this effort. Choose low for faster summaries, or none if your model supports disabling reasoning. Normal chat keeps its settings.',
        ),
      );
      const maxOutput = field(
        advancedGrid,
        'Maximum output tokens',
        'agy-max-output',
        existing?.maxOutputTokens != null ? String(existing.maxOutputTokens) : '',
        'number',
      );
      const context = field(
        advancedGrid,
        'Context window (tokens)',
        'agy-context-window',
        existing?.contextWindow != null ? String(existing.contextWindow) : '',
        'number',
      );
      const compactionThreshold = field(
        advancedGrid,
        'IDE compaction threshold (%)',
        'agy-compaction-threshold',
        existing?.compactionThresholdPercent != null ? String(existing.compactionThresholdPercent) : '',
        'number',
      );
      compactionThreshold.min = '10';
      compactionThreshold.max = '90';
      compactionThreshold.placeholder = 'IDE default';
      advancedGrid.append(
        element(
          'p',
          'agy-muted',
          'Optional, 10–90% of the actual context window in new tokens since the previous checkpoint. Native counts may differ from provider totals. With many tools, start at 50%; higher values can trim older history before a full checkpoint. Leave blank for IDE defaults. The threshold is capped to reserve the model output limit plus 1,024 tokens. Set accurate context and output limits, then fully quit and reopen the IDE; the model cache may take an additional turn to refresh.',
        ),
      );
      advancedGrid.append(
        element(
          'p',
          'agy-muted',
          'IDE 2.5.5 needs at least 50,000 input tokens after those reserves. Its native picker may show a compatibility context, for example 90,000 for a real 85,000-token model. Your saved context and provider limit remain 85,000 in that example, and the custom checkpoint policy uses that real limit.',
        ),
      );
      const timeout = field(
        advancedGrid,
        'Request timeout (milliseconds)',
        'agy-timeout',
        existing?.timeout != null ? String(existing.timeout) : '',
        'number',
      );
      const retries = field(
        advancedGrid,
        'Maximum retries (0–5)',
        'agy-max-retries',
        existing?.maxRetries != null ? String(existing.maxRetries) : '',
        'number',
      );
      retries.max = '5';
      const vision = selectField(
        advancedGrid,
        'Image input',
        'agy-vision',
        [
          ['', 'Auto detect'],
          ['true', 'Supported'],
          ['false', 'Unsupported'],
        ],
        existing?.supportsVision == null ? '' : String(existing.supportsVision),
      );
      const rawUrl = selectField(
        advancedGrid,
        'Endpoint path',
        'agy-raw-url',
        [
          ['false', 'Normalize for provider'],
          ['true', 'Use exactly as entered'],
        ],
        String(existing?.rawUrl === true),
      );
      const tls = selectField(
        advancedGrid,
        'TLS certificates',
        'agy-tls',
        [
          ['false', 'Verify certificates'],
          ['true', 'Allow self-signed certificates'],
        ],
        String(existing?.allowUnauthorized === true),
      );
      const enabled = selectField(
        advancedGrid,
        'Model state',
        'agy-enabled',
        [
          ['true', 'Enabled'],
          ['false', 'Disabled'],
        ],
        String(existing?.enabled !== false),
      );
      const initialNativeRoles = Array.isArray(existing?.nativeRoles) ? existing.nativeRoles : [];
      const initialHasOrch = initialNativeRoles.includes('orchestrator');
      const initialHasExec = initialNativeRoles.includes('executor');
      const nativeRoles = selectField(
        advancedGrid,
        'Orchestrator / Executor dropdowns',
        'agy-native-roles',
        [
          ['', 'Off (default)'],
          ['orchestrator', 'Orchestrator only'],
          ['executor', 'Executor only'],
          ['orchestrator,executor', 'Orchestrator and Executor'],
        ],
        initialHasOrch && initialHasExec
          ? 'orchestrator,executor'
          : initialHasOrch
            ? 'orchestrator'
            : initialHasExec
              ? 'executor'
              : '',
      );
      advancedGrid.append(
        element(
          'p',
          'agy-muted',
          'Optional opt-in to advertise this model in the native Orchestrator Model and/or Executor Model dropdowns on CCPA-routed accounts. Accounts routed to AICode do not list custom models in those dropdowns.',
        ),
      );
      advanced.append(advancedGrid);
      const fallbacks = field(
        advanced,
        'Fallback model configuration names (comma separated)',
        'agy-fallback-models',
        Array.isArray(existing?.fallbackModels) ? existing.fallbackModels.join(', ') : '',
      );
      const headers = jsonField(advanced, 'Custom headers (JSON)', 'agy-custom-headers', existing?.customHeaders);
      const extraBody = jsonField(advanced, 'Additional request fields (JSON)', 'agy-extra-body', existing?.extraBody);
      const systemPrompt = textAreaField(
        advanced,
        'System prompt (added after Antigravity’s own instructions)',
        'agy-system-prompt',
        existing?.systemPrompt,
        'For example: Always answer in Turkish.',
      );
      const breaker = existing?.circuitBreaker as
        | { enabled?: boolean; failureThreshold?: number; cooldownMs?: number }
        | undefined;
      const breakerGrid = element('div', 'agy-grid');
      const breakerEnabled = selectField(
        breakerGrid,
        'Circuit breaker',
        'agy-breaker-enabled',
        [
          ['', 'Default'],
          ['true', 'Enabled'],
          ['false', 'Disabled'],
        ],
        breaker?.enabled == null ? '' : String(breaker.enabled),
      );
      const breakerThreshold = field(
        breakerGrid,
        'Failures before cooldown',
        'agy-breaker-threshold',
        breaker?.failureThreshold != null ? String(breaker.failureThreshold) : '',
        'number',
      );
      const breakerCooldown = field(
        breakerGrid,
        'Cooldown (milliseconds)',
        'agy-breaker-cooldown',
        breaker?.cooldownMs != null ? String(breaker.cooldownMs) : '',
        'number',
      );
      advanced.append(breakerGrid);
      body.append(advanced);
      const discovery = element('div', 'agy-discovery');
      const discoveryFilter = element('div');
      discoveryFilter.hidden = true;
      const discoverySearch = field(discoveryFilter, 'Search provider models', 'agy-discovery-search', '', 'search');
      discoverySearch.placeholder = 'Filter by model name or ID';
      discoverySearch.addEventListener('input', () => showChoices());
      let choices: ModelChoice[] = [];
      const selected = new Set<string>();
      function hasWorkersAuthentication(customHeaders?: Record<string, unknown>): boolean {
        const authentication = Object.fromEntries(
          Object.entries(customHeaders || {}).map(([key, value]) => [
            key.toLowerCase(),
            typeof value === 'string' ? value.trim() : '',
          ]),
        );
        return !!(
          (apiKey.value.trim() && apiKey.value.trim() !== 'none') ||
          authentication.authorization ||
          (authentication['x-auth-key'] && authentication['x-auth-email'])
        );
      }
      function connection(): Partial<CustomModelEntry> {
        const endpoint = validUrl(apiUrl.value);
        const customHeaders = readJson(headers, 'Custom headers');
        if (workersConnection()) {
          if (
            !/^\/client\/v4\/accounts\/[a-f0-9]{32}\/ai\/v1(?:\/chat\/completions)?\/?$/i.test(
              new URL(endpoint).pathname,
            )
          )
            throw new Error('Replace ACCOUNT_ID in the Cloudflare API URL with your 32-character Account ID.');
          if (apiFormat.value !== 'openai')
            throw new Error('Cloudflare Workers AI requires the OpenAI compatible API format.');
          if (!hasWorkersAuthentication(customHeaders))
            throw new Error('Enter a Cloudflare Workers AI API token or authentication headers.');
        }
        return {
          provider: provider.value,
          apiUrl: endpoint,
          apiKey: keylessOpencode() ? 'none' : apiKey.value.trim() || 'none',
          apiFormat: apiFormat.value,
          name: existing?.name,
          allowUnauthorized: tls.value === 'true',
          externalModelName: modelId.value.trim(),
          customHeaders,
          rawUrl: rawUrl.value === 'true',
          ...(provider.value === 'google-cloudcode'
            ? {
                googleAccounts: readAccounts(),
                googleProject: googleProject.value.trim(),
                googlePool: {
                  ...initialPool,
                  preferredAccountId: readAccounts().some((account) => account.id === initialPool?.preferredAccountId)
                    ? initialPool?.preferredAccountId
                    : undefined,
                  strategy: poolStrategy.value,
                  nativeFailoverEnabled: nativeFailover.value === 'true',
                  maxConcurrency: readNumber(poolConcurrency, 'Account concurrency', 1),
                  cooldownMs: readNumber(poolCooldown, 'Account cooldown', 1),
                },
              }
            : {}),
        };
      }
      function modelConfig(id: string, title: string, localName?: string): CustomModelEntry {
        if (!id.trim()) throw new Error('Enter the provider model ID.');
        if (preset().keyRequired && !keylessOpencode() && !apiKey.value.trim() && !workersConnection())
          throw new Error('Enter an API key for this provider.');
        if (provider.value === 'google-cloudcode' && !readAccounts().some((account) => account.enabled !== false))
          throw new Error('Add and enable at least one Google account.');
        const maxRetries = readNumber(retries, 'Maximum retries');
        if (maxRetries != null && maxRetries > 5) throw new Error('Maximum retries cannot exceed 5.');
        const compactionThresholdPercent = readNumber(compactionThreshold, 'IDE compaction threshold', 10);
        if (compactionThresholdPercent != null && compactionThresholdPercent > 90)
          throw new Error('IDE compaction threshold cannot exceed 90%.');
        if (compactionThresholdPercent != null && !context.value.trim())
          throw new Error('Set the actual context window before configuring the IDE compaction threshold.');
        const customHeaders = readJson(headers, 'Custom headers');
        if (customHeaders && Object.values(customHeaders).some((value) => typeof value !== 'string'))
          throw new Error('Custom header values must be strings.');
        return {
          ...(mode === 'edit' && existing ? existing : {}),
          ...connection(),
          name: localName || name.value.trim() || uniqueName(savedNameFor(provider.value, id)),
          provider: provider.value,
          apiUrl: apiUrl.value.trim(),
          apiKey: keylessOpencode() ? 'none' : apiKey.value.trim() || 'none',
          externalModelName: id.trim(),
          displayName: title || id.trim(),
          description: description.value.trim(),
          enabled: enabled.value === 'true',
          nativeRoles: nativeRoles.value
            ? (nativeRoles.value.split(',') as ('orchestrator' | 'executor')[])
            : undefined,
          apiFormat: apiFormat.value,
          googleAccounts: provider.value === 'google-cloudcode' ? readAccounts() : undefined,
          googleProject: provider.value === 'google-cloudcode' ? googleProject.value.trim() || undefined : undefined,
          googlePool:
            provider.value === 'google-cloudcode'
              ? {
                  ...initialPool,
                  preferredAccountId: readAccounts().some((account) => account.id === initialPool?.preferredAccountId)
                    ? initialPool?.preferredAccountId
                    : undefined,
                  strategy: poolStrategy.value,
                  nativeFailoverEnabled: nativeFailover.value === 'true',
                  maxConcurrency: readNumber(poolConcurrency, 'Account concurrency', 1),
                  cooldownMs: readNumber(poolCooldown, 'Account cooldown', 1),
                }
              : undefined,
          reasoningEffort: effort.value || undefined,
          compactionReasoningEffort: compactionEffort.value || undefined,
          compactionThresholdPercent,
          thinkingBudget: readNumber(thinking, 'Thinking budget'),
          maxOutputTokens: readNumber(maxOutput, 'Maximum output tokens', 1),
          contextWindow: readNumber(context, 'Context window', 1),
          timeout: readNumber(timeout, 'Timeout', 1),
          maxRetries,
          fallbackModels: fallbacks.value
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean),
          customHeaders,
          extraBody: readJson(extraBody, 'Additional request fields'),
          systemPrompt: systemPrompt.value.trim() || undefined,
          supportsVision: vision.value === '' ? undefined : vision.value === 'true',
          rawUrl: rawUrl.value === 'true',
          allowUnauthorized: tls.value === 'true',
          circuitBreaker:
            breakerEnabled.value || breakerThreshold.value || breakerCooldown.value
              ? {
                  enabled: breakerEnabled.value !== 'false',
                  failureThreshold: readNumber(breakerThreshold, 'Failure threshold', 1),
                  cooldownMs: readNumber(breakerCooldown, 'Cooldown', 1),
                }
              : undefined,
          ...(existing?.name && mode === 'edit'
            ? { originalName: existing.name }
            : existing?.name
              ? { copyFrom: existing.name }
              : {}),
        };
      }
      function showChoices(): void {
        discovery.replaceChildren();
        discoveryFilter.hidden = !choices.length;
        if (!choices.length) return;
        const query = discoverySearch.value.trim().toLowerCase();
        const visible = choices.filter((model) =>
          `${model.displayName || ''} ${model.id}`.toLowerCase().includes(query),
        );
        const toolbar = element('div', 'agy-actions');
        const count = element(
          'span',
          'agy-muted',
          `${visible.length} of ${choices.length} models · ${selected.size} selected`,
        );
        toolbar.append(
          count,
          button(
            query ? 'Select filtered' : 'Select all',
            () => {
              for (const model of visible) selected.add(model.id);
              showChoices();
            },
            status,
          ),
          button(
            'Clear selection',
            () => {
              selected.clear();
              showChoices();
            },
            status,
          ),
        );
        discovery.append(toolbar);
        if (!visible.length) discovery.append(element('p', 'agy-muted', 'No provider models match this search.'));
        for (const model of visible) {
          const label = element('label', 'agy-choice');
          const checkbox = element('input');
          checkbox.type = 'checkbox';
          checkbox.checked = selected.has(model.id);
          checkbox.addEventListener('change', () => {
            if (checkbox.checked) selected.add(model.id);
            else selected.delete(model.id);
            count.textContent = `${visible.length} of ${choices.length} models · ${selected.size} selected`;
          });
          label.append(
            checkbox,
            element(
              'span',
              '',
              model.displayName && model.displayName !== model.id ? `${model.displayName} · ${model.id}` : model.id,
            ),
          );
          discovery.append(label);
        }
      }
      const actions = element('div', 'agy-actions');
      actions.append(
        button(
          'Test connection',
          async () => {
            setStatus(status, 'Testing…');
            const result = requireSuccess(await storageAPI.testModelConnection(connection()));
            setStatus(status, result.message || 'Connection successful.');
          },
          status,
        ),
        button(
          'Test generation (may incur charges)',
          async () => {
            setStatus(status, 'Sending a short generation test…');
            const result = requireSuccess(await storageAPI.testModelGeneration(connection()));
            setStatus(status, result.message || 'Generation succeeded.');
          },
          status,
        ),
        button(
          'Fetch provider models',
          async () => {
            setStatus(status, 'Fetching models…');
            const result = await storageAPI.discoverModels(connection());
            requireSuccess(result);
            choices = result.models || [];
            discoverySearch.value = '';
            selected.clear();
            showChoices();
            setStatus(
              status,
              choices.length
                ? 'Select models below, then choose Add selected.'
                : 'This provider returned no models. You can enter a model ID manually.',
            );
          },
          status,
        ),
        button(
          'Save model',
          async () => {
            requireSuccess(await storageAPI.saveCustomModel(modelConfig(modelId.value, displayName.value.trim())));
            await modelsChanged();
            close();
          },
          status,
          true,
        ),
      );
      body.append(actions, discoveryFilter, discovery);
      body.append(
        button(
          'Add selected',
          async () => {
            if (!selected.size) throw new Error('Select at least one model from the fetched list.');
            let saved = 0;
            for (const choice of choices.filter((model) => selected.has(model.id))) {
              const prior = modelList.find(
                (model) =>
                  model.provider === provider.value &&
                  model.apiUrl === apiUrl.value.trim() &&
                  model.externalModelName === choice.id,
              );
              const config = modelConfig(
                choice.id,
                choice.displayName || choice.id,
                prior?.name || uniqueName(savedNameFor(provider.value, choice.id)),
              );
              // Prefer explicit form overrides; otherwise retain the catalog's advertised limits/capabilities.
              for (const key of ['contextWindow', 'maxOutputTokens', 'supportsVision', 'supportsThinking'] as const) {
                if (config[key] === undefined && choice[key] !== undefined) config[key] = choice[key];
              }
              if (
                typeof config.contextWindow === 'number' &&
                typeof config.maxOutputTokens === 'number' &&
                config.maxOutputTokens >= config.contextWindow &&
                !maxOutput.value.trim()
              ) {
                config.maxOutputTokens = config.contextWindow > 1 ? config.contextWindow - 1 : undefined;
              }
              delete config.originalName;
              if (prior) config.originalName = prior.name;
              else if (existing?.name) config.copyFrom = existing.name;
              requireSuccess(await storageAPI.saveCustomModel(config));
              saved++;
            }
            await modelsChanged();
            setStatus(status, `Saved ${saved} models.`);
          },
          status,
        ),
      );
      provider.addEventListener('change', () => {
        apiUrl.value = preset().defaultUrl;
        apiFormat.value = preset().apiFormat;
        apiKey.value = '';
        apiKey.placeholder = preset().keyRequired ? 'Enter provider API key' : 'Optional for local servers';
        updateWorkersHint();
        choices = [];
        selected.clear();
        discoverySearch.value = '';
        showChoices();
        updateGoogleVisibility();
      });
    } catch (error) {
      setStatus(status, error instanceof Error ? error.message : 'Could not open model settings.', true);
    }
  }

  async function openImportExport(kind: 'import' | 'export'): Promise<void> {
    const { body, status } = openModal(kind === 'export' ? 'Export models' : 'Import models');
    body.append(
      element(
        'p',
        'agy-muted',
        kind === 'export'
          ? 'Credentials are removed from this export. Add API keys on the destination device.'
          : 'Paste a model configuration as JSON or an exported base64 string. Existing configurations are merged by name.',
      ),
    );
    const input = jsonField(body, 'Configuration', 'agy-config-json', undefined);
    input.rows = 14;
    if (kind === 'export') {
      input.readOnly = true;
      try {
        input.value = JSON.stringify(await ipcRenderer.invoke('storage:export-custom-models'), null, 2);
      } catch (error) {
        setStatus(status, String(error), true);
      }
      const actions = element('div', 'agy-actions');
      actions.append(
        button(
          'Select all',
          () => {
            input.focus();
            input.select();
          },
          status,
        ),
        button(
          'Copy JSON',
          async () => {
            await navigator.clipboard.writeText(input.value);
            setStatus(status, 'Configuration copied.');
          },
          status,
        ),
      );
      body.append(actions);
    } else {
      const file = field(body, 'Or choose a JSON file', 'agy-import-file', '', 'file');
      file.accept = '.json,application/json';
      file.addEventListener('change', async () => {
        try {
          const selected = file.files?.[0];
          if (!selected) return;
          if (selected.size > 2 * 1024 * 1024) throw new Error('Configuration files must be smaller than 2 MB.');
          input.value = await selected.text();
        } catch (error) {
          setStatus(status, String(error), true);
        }
      });
      body.append(
        button(
          'Import configuration',
          async () => {
            if (!input.value.trim()) throw new Error('Paste a configuration or choose a file first.');
            const result = requireSuccess(await ipcRenderer.invoke('storage:import-custom-models', input.value.trim()));
            await modelsChanged();
            setStatus(status, `Imported ${result.count ?? 0} models. Add any missing API keys before use.`);
          },
          status,
          true,
        ),
      );
    }
  }
  async function discoverLocal(): Promise<void> {
    const { body, status } = openModal('Local model servers');
    setStatus(status, 'Checking Ollama, LM Studio and llama.cpp on this computer…');
    try {
      const result = (await ipcRenderer.invoke('storage:discover-local')) as ActionResult & {
        servers?: { provider: string; apiUrl: string; models: ModelChoice[] }[];
      };
      requireSuccess(result);
      if (!body.isConnected) return;
      setStatus(
        status,
        result.servers?.length
          ? 'Choose a server to configure its models.'
          : 'No local model servers were found. Start a server or add its URL manually.',
      );
      for (const server of result.servers || []) {
        const row = element('div', 'agy-row');
        row.append(
          element('span', '', `${server.provider} · ${server.models.length} models`),
          element('div', 'agy-muted', server.apiUrl),
          button(
            'Configure',
            () =>
              openModelModal(
                { name: '', provider: server.provider, apiUrl: server.apiUrl, apiKey: 'none', externalModelName: '' },
                'discover',
              ),
            status,
          ),
        );
        body.append(row);
      }
    } catch (error) {
      setStatus(status, String(error), true);
    }
  }
  function openGenerationTest(model: CustomModelEntry): void {
    const { body, status } = openModal('Test model generation');
    body.append(element('p', '', `Model: ${model.displayName || model.externalModelName || model.name}`));
    body.append(
      element(
        'p',
        'agy-muted',
        'Sends one “Reply with OK.” request with a 1024-token output limit using this model’s saved settings. Your provider may charge for the request. No conversation content is sent.',
      ),
    );
    body.append(
      button(
        'Run generation test',
        async () => {
          setStatus(status, 'Sending a short generation test…');
          const result = requireSuccess(await storageAPI.testModelGeneration(model));
          setStatus(status, result.message || 'Generation succeeded.');
        },
        status,
        true,
      ),
    );
  }

  async function openDiagnostics(): Promise<void> {
    const { body, status } = openModal('Proxy diagnostics');
    body.append(
      element(
        'p',
        'agy-muted',
        'Measured requests from this proxy process only; restarting clears the history. Up to 200 completed requests are retained. Prompts, responses, URLs and credentials are not recorded. Gateway requests have separate history in its dashboard.',
      ),
    );
    const summary = element('div');
    summary.id = 'agy-diagnostics-summary';
    const search = field(body, 'Filter by model or provider', 'agy-diagnostics-search');
    const recent = element('div');
    const list = element('div');
    list.id = 'agy-diagnostics-requests';
    const output = element('textarea');
    output.id = 'agy-diagnostics-export';
    output.readOnly = true;
    output.rows = 8;
    output.hidden = true;
    output.setAttribute('aria-label', 'Exported diagnostic metadata');
    let snapshot: DiagnosticsSnapshot | undefined;
    const token = (value: unknown) => (typeof value === 'number' ? value.toLocaleString() : 'unknown');
    const render = () => {
      if (!snapshot) return;
      const s = snapshot.summary;
      summary.replaceChildren(
        element(
          'p',
          '',
          `${s.requests} completed · ${snapshot.active} active · ${s.succeeded} succeeded · ${s.failed} failed · ${s.cancelled} cancelled`,
        ),
      );
      summary.append(
        element(
          'p',
          'agy-muted',
          s.measuredRequests
            ? `Provider-reported tokens: ${token(s.measuredInputRequests ? s.inputTokens : undefined)} input · ${token(s.measuredOutputRequests ? s.outputTokens : undefined)} output · ${token(s.measuredCachedRequests ? s.cachedTokens : undefined)} cached. Usage received for ${s.measuredRequests} of ${s.requests} requests; totals exclude unknown usage.`
            : 'Token usage: unknown. No provider-reported usage received yet.',
        ),
      );
      recent.replaceChildren();
      if (snapshot.recentModels.length)
        recent.append(element('p', 'agy-muted', `Recently used: ${snapshot.recentModels.join(' · ')}`));
      list.replaceChildren();
      const query = search.value.trim().toLowerCase();
      const rows = snapshot.requests.filter((r) =>
        `${r.model} ${r.provider} ${r.overflowFrom || ''} ${r.requestedModel || ''}`.toLowerCase().includes(query),
      );
      if (!rows.length) list.append(element('p', 'agy-muted', 'No matching requests recorded.'));
      for (const r of rows) {
        const row = element('div', 'agy-row');
        row.append(element('strong', '', `${r.model} · ${r.provider}`));
        row.append(
          element(
            'div',
            'agy-muted',
            `${new Date(r.timestamp).toLocaleTimeString()} · ${r.outcome}${r.status ? ` (HTTP ${r.status})` : ''} · ${r.latencyMs} ms · ${r.kind === 'generation-test' ? 'generation test' : r.stream ? 'streaming' : 'request'}`,
          ),
        );
        if (r.kind === 'native')
          row.append(
            element(
              'div',
              'agy-muted',
              r.route === 'account-pool'
                ? 'Native request sent to Google through the account pool'
                : 'Native request sent to Google (uses Google quota)',
            ),
          );
        if (r.requestedModel) row.append(element('div', 'agy-muted', `Asked for ${r.requestedModel}`));
        if (r.overflowFrom)
          row.append(element('div', 'agy-muted', `Overflow from ${r.overflowFrom} after a Google quota error`));
        row.append(
          element(
            'div',
            'agy-muted',
            `Tokens: ${token(r.inputTokens)} input · ${token(r.outputTokens)} output · ${token(r.cachedTokens)} cached`,
          ),
        );
        list.append(row);
      }
    };
    const refresh = async () => {
      snapshot = await ipcRenderer.invoke('storage:get-diagnostics');
      requireSuccess(snapshot);
      if (body.isConnected) render();
    };
    search.addEventListener('input', render);
    const actions = element('div', 'agy-actions');
    actions.append(
      button('Refresh diagnostics', refresh, status),
      button(
        'Export diagnostics',
        () => {
          output.value = JSON.stringify(snapshot, null, 2);
          output.hidden = false;
          output.focus();
          output.select();
        },
        status,
      ),
      button(
        'Clear diagnostic history',
        async () => {
          requireSuccess(await ipcRenderer.invoke('storage:clear-diagnostics'));
          output.value = '';
          output.hidden = true;
          await refresh();
        },
        status,
      ),
    );
    body.append(summary, recent, actions, output, list);
    await refresh();
  }

  async function openGateway(): Promise<void> {
    const { body, status } = openModal('Remote gateway');
    try {
      const saved = (await ipcRenderer.invoke('storage:get-gateway')) as GatewayConfig;
      if (!body.isConnected) return;
      body.append(
        element(
          'p',
          'agy-muted',
          'Connect to your proxy gateway to import its model aliases and open its management dashboard.',
        ),
      );
      const url = field(body, 'Gateway URL', 'agy-gateway-url', saved?.url || '', 'url');
      const token = field(body, 'Gateway token', 'agy-gateway-token', saved?.token || '', 'password');
      const dashboard = field(body, 'Dashboard URL (optional)', 'agy-dashboard-url', saved?.dashboardUrl || '', 'url');
      const config = (): GatewayConfig => ({
        url: validUrl(url.value),
        token: token.value.trim(),
        dashboardUrl: dashboard.value.trim() ? validUrl(dashboard.value) : '',
      });
      const save = async () => {
        requireSuccess(await ipcRenderer.invoke('storage:save-gateway', config()));
      };
      const actions = element('div', 'agy-actions');
      actions.append(
        button(
          'Save connection',
          async () => {
            await save();
            setStatus(status, 'Gateway connection saved.');
          },
          status,
          true,
        ),
        button(
          'Test gateway',
          async () => {
            setStatus(status, 'Connecting…');
            const result = requireSuccess(await ipcRenderer.invoke('storage:test-gateway', config()));
            setStatus(status, result.message || 'Gateway reachable and authentication accepted.');
          },
          status,
        ),
        button(
          'Import model aliases',
          async () => {
            await save();
            const result = requireSuccess(await ipcRenderer.invoke('storage:import-gateway-models'));
            await modelsChanged();
            setStatus(status, `Imported ${result.count ?? 0} gateway models.`);
          },
          status,
        ),
        button(
          'Open dashboard',
          async () => {
            await save();
            requireSuccess(await ipcRenderer.invoke('storage:open-gateway-dashboard'));
          },
          status,
        ),
      );
      body.append(actions);
    } catch (error) {
      setStatus(status, String(error), true);
    }
  }
  function isSettingsSurface(node: HTMLElement): boolean {
    if (!isSettingsContent(node)) return false;
    if (
      node.matches(
        '[role="dialog"][aria-label="Settings"],.settings-modal-container,[data-testid="settings-view"],[data-testid="settings-panel"]',
      )
    ) {
      return true;
    }
    const testId = node.getAttribute('data-testid') || '';
    if (/settings/i.test(testId)) return true;
    if (node.matches('[role="dialog"],[aria-modal="true"]')) {
      const ariaLabel = node.getAttribute('aria-label') || '';
      if (/settings/i.test(ariaLabel)) return true;
      const labelledBy = node.getAttribute('aria-labelledby');
      if (labelledBy) {
        const labelText = labelledBy
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.textContent?.trim() || '')
          .join(' ');
        if (/settings/i.test(labelText)) return true;
      }
      const hasSettingsHeading = Array.from(node.querySelectorAll<HTMLElement>('h1,h2,h3,[role="heading"]')).some(
        (heading) => /^settings(?:\s*(?:&|and)\s*preferences)?$/i.test(heading.textContent?.trim() || ''),
      );
      if (hasSettingsHeading) return true;
    }
    return false;
  }
  function settingsHeadingText(node: HTMLElement): string {
    if (node.children.length === 0) return node.textContent?.trim() || '';
    if (
      node.matches('h1,h2,h3,h4,[role="heading"]') &&
      !node.querySelector('h1,h2,h3,h4,[role="heading"],button,input,select,textarea,p,ul,ol,table')
    ) {
      return (node.textContent || '').replace(/\s+/g, ' ').trim();
    }
    return '';
  }
  function findSettingsMount(): HTMLElement | null {
    // Desktop settings are a modal over /c/...; older layouts use a settings route.
    // A chat span saying "MCP" is not evidence that the settings page is open.
    const settingsRoot = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[role="dialog"],[aria-modal="true"],.settings-modal-container,[data-testid="settings-view"],[data-testid="settings-panel"],[data-testid*="settings" i]',
      ),
    ).find(isSettingsSurface);
    const settingsRoute =
      /^\/settings(?:\/|$)/i.test(window.location.pathname) ||
      /^#\/?settings(?:\/|\?|$)/i.test(window.location.hash) ||
      /[?&]settings(?:=|&|$)/i.test(window.location.search);
    const root = settingsRoot || (settingsRoute ? document.body : null);
    if (!root) return null;
    const headings = Array.from(root.querySelectorAll<HTMLElement>('h1,h2,h3,h4,[role="heading"],div,span'));
    const heading = headings.find(
      (node) =>
        /^(Models?\s*(?:&|and)\s*(?:Usage|Quota|Billing|Limits)|Usage\s*(?:&|and)\s*Models?|Model\s*(?:Settings|Providers)|Models|AI\s*Models|Providers|MCP\s*Servers|MCP)$/i.test(
          settingsHeadingText(node),
        ) && isSettingsContent(node),
    );
    if (heading) {
      const section = heading.closest('section');
      if (section && root.contains(section)) return section;
      const panel = heading.closest('[role="tabpanel"]');
      if (panel && root.contains(panel)) return panel as HTMLElement;
      let content: HTMLElement = heading;
      while (content.parentElement && content.parentElement !== root) {
        if (content.parentElement.classList.contains('overflow-y-auto')) return content;
        content = content.parentElement;
      }
      const fallback = heading.parentElement?.parentElement || heading.parentElement;
      return fallback && root.contains(fallback) ? fallback : root;
    }
    const refresh = findRefreshButton(root);
    const legacy = refresh?.parentElement?.parentElement?.parentElement;
    if (
      legacy &&
      root.contains(legacy) &&
      isSettingsContent(legacy) &&
      /MCP|Model Context Protocol/i.test(legacy.textContent || '')
    )
      return legacy;
    return null;
  }
  function injectCustomModelsSection(): void {
    try {
      const mount = findSettingsMount();
      const existing = document.getElementById('agy-custom-models-section');
      if (existing && mount && existing.parentElement === mount) return;
      existing?.remove();
      if (!mount) return;
      installStyles();
      const section = element('section');
      section.id = 'agy-custom-models-section';
      section.setAttribute('aria-label', 'Custom Models');
      const header = element('div', 'agy-toolbar');
      const addModel = button('Add model', () => openModelModal(), undefined, true);
      addModel.id = 'agy-add-model';
      header.append(element('h2', '', 'Custom Models'), addModel);
      const actions = element('div', 'agy-actions');
      let offlineEnabled = false;
      const offlineBtn = button(
        'Offline mode: Off',
        async () => {
          const next = !offlineEnabled;
          const res = await storageAPI.setOfflineMode(next);
          if (res?.error) throw new Error(res.error);
          offlineEnabled = Boolean(res?.offlineMode ?? next);
          offlineBtn.textContent = offlineEnabled ? 'Offline mode: On (Local only)' : 'Offline mode: Off';
          offlineBtn.setAttribute('aria-pressed', String(offlineEnabled));
          const mainStatus = document.getElementById('agy-main-status');
          if (mainStatus) {
            setStatus(
              mainStatus,
              offlineEnabled
                ? 'Offline Mode enabled — non-loopback cloud requests are blocked; only local models (127.0.0.1 / localhost) are served.'
                : 'Offline Mode disabled — cloud and local models are both available.',
            );
          }
        },
      );
      offlineBtn.id = 'agy-offline-mode-toggle';
      offlineBtn.setAttribute('aria-pressed', 'false');
      void storageAPI
        .getOfflineMode()
        .then((res) => {
          if (!offlineBtn.isConnected) return;
          offlineEnabled = Boolean(res?.offlineMode);
          offlineBtn.textContent = offlineEnabled ? 'Offline mode: On (Local only)' : 'Offline mode: Off';
          offlineBtn.setAttribute('aria-pressed', String(offlineEnabled));
        })
        .catch(() => {});
      actions.append(
        button('Discover local', discoverLocal),
        offlineBtn,
        button('Import', () => openImportExport('import')),
        button('Export', () => openImportExport('export')),
        button('Remote gateway', openGateway),
        button('Diagnostics', openDiagnostics),
      );
      const search = field(section, 'Search models', 'agy-model-search', searchTerm, 'search');
      search.placeholder = 'Search by name, model ID or provider';
      search.addEventListener('input', () => {
        searchTerm = search.value.trim().toLowerCase();
        void renderCustomModelsList();
      });
      const content = element('div');
      content.id = 'agy-custom-models-content';
      const fleet = element('div', 'agy-fleet');
      fleet.id = 'agy-google-account-pool-section';
      fleet.setAttribute('aria-label', 'Google account fleet and quotas');
      fleet.hidden = true;
      const omniQuota = element('div', 'agy-omni-quota-card');
      omniQuota.id = 'agy-omniswarm-quota-section';
      omniQuota.setAttribute('aria-label', 'OmniSwarm 5-hour and weekly quota');
      omniQuota.hidden = true;
      const status = statusNode();
      status.id = 'agy-main-status';
      section.prepend(
        header,
        element('p', 'agy-muted', 'Provider connections, local models and remote gateways.'),
        actions,
      );
      section.append(status, omniQuota, fleet, content);
      mount.append(section);
      void renderCustomModelsList();
    } catch (error) {
      console.error('[Model Patch] Failed to mount Custom Models UI:', error);
    }
  }
  function findUsageSettingsMount(): HTMLElement | null {
    const settingsRoot = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[role="dialog"],[aria-modal="true"],.settings-modal-container,[data-testid="settings-view"],[data-testid="settings-panel"],[data-testid*="settings" i]',
      ),
    ).find(isSettingsSurface);
    const root = settingsRoot || (/^\/settings(?:\/|$)/i.test(window.location.pathname) ? document.body : null);
    if (!root) return null;
    const headings = Array.from(root.querySelectorAll<HTMLElement>('h1,h2,h3,h4,[role="heading"],div,span'));
    const heading = headings.find(
      (node) => /^Usage$/i.test(settingsHeadingText(node)) && isSettingsContent(node),
    );
    if (!heading) return null;
    const section = heading.closest('section');
    if (section && root.contains(section)) return section;
    const panel = heading.closest('[role="tabpanel"]');
    if (panel && root.contains(panel)) return panel as HTMLElement;
    let content: HTMLElement = heading;
    while (content.parentElement && content.parentElement !== root) {
      if (content.parentElement.classList.contains('overflow-y-auto')) return content;
      content = content.parentElement;
    }
    const fallback = heading.parentElement?.parentElement || heading.parentElement;
    return fallback && root.contains(fallback) ? fallback : root;
  }
  function injectUsageTabOmniQuota(): void {
    try {
      const mount = findUsageSettingsMount();
      const existing = document.getElementById('agy-omniswarm-usage-section');
      if (existing && mount && existing.parentElement === mount) return;
      existing?.remove();
      if (!mount) return;
      installStyles();
      const card = element('div', 'agy-omni-quota-card');
      card.id = 'agy-omniswarm-usage-section';
      card.setAttribute('aria-label', 'OmniSwarm 5-hour and weekly quota');
      card.style.marginTop = '20px';
      mount.append(card);
      const nativeRefresh = mount.querySelector<HTMLButtonElement>('button[aria-label*="refresh" i], button[title*="refresh" i]');
      if (nativeRefresh && !nativeRefresh.dataset.agyOmniHooked) {
        nativeRefresh.dataset.agyOmniHooked = '1';
        nativeRefresh.addEventListener('click', () => {
          void refreshOmniSwarmQuota(true);
        });
      }
      void refreshOmniSwarmQuota(true);
    } catch (error) {
      console.error('[Model Patch] Failed to mount OmniSwarm Usage UI:', error);
    }
  }
  let pickerSearch: { menu: HTMLElement; update: () => void; cleanup: () => void } | undefined;
  function pickerVisible(menu: HTMLElement): boolean {
    if (!menu.isConnected) return false;
    for (let node: HTMLElement | null = menu; node; node = node.parentElement) {
      if (node.hidden || node.getAttribute('aria-hidden') === 'true' || node.getAttribute('data-state') === 'closed')
        return false;
      const style = window.getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  }
  function checkModelPickerSearch(): void {
    if (pickerSearch) {
      if (pickerVisible(pickerSearch.menu)) {
        pickerSearch.update();
        return;
      }
      pickerSearch.cleanup();
      pickerSearch = undefined;
    }
    const menus = Array.from(document.querySelectorAll<HTMLElement>('[role="menu"], [role="listbox"]'));
    const menu = menus.find((candidate) => {
      if (
        !pickerVisible(candidate) ||
        candidate.closest('#agy-modal-overlay, #agy-custom-models-section') ||
        candidate.parentElement?.closest('[role="menu"], [role="listbox"]') ||
        candidate.matches('[data-radix-menu-sub-content], [data-radix-dropdown-menu-sub-content]')
      )
        return false;
      const trigger = document.getElementById(candidate.getAttribute('aria-labelledby') || '');
      if (trigger?.closest('[role="menuitem"], [role="menuitemradio"]')) return false;
      const leaves = Array.from(candidate.querySelectorAll<HTMLElement>('*')).filter((node) => !node.children.length);
      const labels = leaves.map((node) => node.textContent?.trim() || '').filter(Boolean);
      return labels.slice(0, 2).includes('Model') && labels.some((label) => /^View\s+Usage$/i.test(label));
    });
    if (!menu) return;
    installStyles();
    const box = element('div', 'agy-model-search-box');
    const input = element('input', 'agy-model-search-input');
    input.type = 'search';
    input.placeholder = 'Search models…';
    input.setAttribute('aria-label', 'Search models');
    const empty = element('div', 'agy-model-no-results', 'No matching models');
    empty.hidden = true;
    box.append(input);
    const header = Array.from(menu.querySelectorAll<HTMLElement>('*')).find(
      (node) => !node.children.length && node.textContent?.trim() === 'Model',
    );
    (header || menu).insertAdjacentElement(header ? 'afterend' : 'afterbegin', box);
    box.after(empty);
    const displays = new Map<HTMLElement, { value: string; priority: string }>();
    const items = () =>
      Array.from(
        menu.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemradio"], [role="option"], button'),
      ).filter(
        (node) =>
          !node.parentElement?.closest('[role="menuitem"], [role="menuitemradio"], [role="option"]') &&
          !node.closest('.agy-model-search-box') &&
          !/^View\s+Usage/i.test(node.textContent?.trim() || ''),
      );
    const restore = (node: HTMLElement) => {
      const old = displays.get(node);
      if (!old) return;
      if (old.value) node.style.setProperty('display', old.value, old.priority);
      else node.style.removeProperty('display');
      displays.delete(node);
    };
    const decorateOmniSwarmLogos = () => {
      for (const node of items()) {
        decorateModelPickerRow(node);
      }
    };
    const update = () => {
      decorateOmniSwarmLogos();
      const query = input.value.trim().toLowerCase();
      let matches = 0;
      for (const node of items()) {
        const matched = !query || (node.textContent || '').toLowerCase().includes(query);
        if (matched) {
          if (displays.has(node)) restore(node);
          if (pickerVisible(node)) matches++;
        } else if (!displays.has(node)) {
          displays.set(node, {
            value: node.style.getPropertyValue('display'),
            priority: node.style.getPropertyPriority('display'),
          });
          node.style.setProperty('display', 'none', 'important');
        }
      }
      const hidden = !query || matches > 0;
      if (empty.hidden !== hidden) empty.hidden = hidden;
    };
    for (const event of ['pointerdown', 'mousedown', 'click']) box.addEventListener(event, (e) => e.stopPropagation());
    input.addEventListener('input', update);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !input.value) return;
      event.stopPropagation();
      if (event.key === 'Escape') {
        event.preventDefault();
        input.value = '';
        update();
      } else if (event.key === 'Enter' || event.key === 'ArrowDown') {
        event.preventDefault();
        const first = items().find(
          (node) =>
            pickerVisible(node) &&
            node.getAttribute('aria-disabled') !== 'true' &&
            !(node as HTMLButtonElement).disabled,
        );
        if (event.key === 'Enter') first?.click();
        else first?.focus();
      }
    });
    pickerSearch = {
      menu,
      update,
      cleanup: () => {
        for (const node of displays.keys()) restore(node);
        box.remove();
        empty.remove();
      },
    };
    decorateOmniSwarmLogos();
    setTimeout(() => {
      if (box.isConnected && pickerVisible(menu)) input.focus();
    }, 0);
  }
  function insertPickerRowLogo(
    node: HTMLElement,
    icon: HTMLElement | SVGSVGElement,
    matcher: (text: string) => boolean,
  ): void {
    const target =
      Array.from(node.querySelectorAll<HTMLElement>('span,div')).find(
        (el) => !el.children.length && matcher(el.textContent || ''),
      ) || node;
    const prev = target !== node ? (target.previousElementSibling as HTMLElement | null) : null;
    if (
      prev &&
      !prev.textContent?.trim() &&
      !prev.querySelector('svg,img,input,button') &&
      prev.tagName !== 'INPUT'
    ) {
      icon.style.marginRight = '0';
      prev.style.display = prev.style.display || 'inline-flex';
      prev.style.alignItems = 'center';
      prev.style.justifyContent = 'center';
      prev.appendChild(icon);
      return;
    }
    target.insertAdjacentElement(target === node ? 'afterbegin' : 'beforebegin', icon);
  }
  const lockedModelMap = new Map<string, string>();
  let lockedModelsLoading = false;
  function refreshLockedModelMap(): void {
    if (lockedModelsLoading) return;
    lockedModelsLoading = true;
    void storageAPI
      .getCustomModels()
      .then((list) => {
        lockedModelMap.clear();
        for (const m of Array.isArray(list) ? list : []) {
          if (m && m.locked === true) {
            const reason = String(m.lockedReason || 'Plus').trim() || 'Plus';
            const disp = String(m.displayName || '').trim().toLowerCase();
            if (disp) lockedModelMap.set(disp, reason);
            const ext = String(m.externalModelName || '').trim().toLowerCase();
            if (ext) lockedModelMap.set(ext, reason);
          }
        }
        decorateAllModelPickerLogos();
      })
      .catch(() => {})
      .finally(() => {
        lockedModelsLoading = false;
      });
  }
  function findLockedReasonForRow(label: string): string | null {
    if (!lockedModelMap.size) return null;
    const norm = label.replace(/\b(?:Plus|Pro|Ultra)\s*$/i, '').trim().toLowerCase();
    if (!norm) return null;
    const direct = lockedModelMap.get(norm);
    if (direct) return direct;
    for (const [key, reason] of lockedModelMap.entries()) {
      if (key.length >= 6 && (norm === key || norm.startsWith(`${key} `) || norm.includes(key))) {
        return reason;
      }
    }
    return null;
  }
  function applyLockedRowState(node: HTMLElement, label: string): void {
    const reason = findLockedReasonForRow(label);
    const existingBadge = node.querySelector<HTMLElement>('[data-agy-locked-badge="1"]');
    if (reason) {
      node.dataset.agyLockedModel = '1';
      node.setAttribute('aria-disabled', 'true');
      node.title = `Requires ${reason} plan`;
      node.style.opacity = '0.46';
      node.style.filter = 'grayscale(0.75)';
      node.style.cursor = 'not-allowed';
      if (!existingBadge) {
        const badge = element('span', 'agy-pool-badge', reason);
        badge.dataset.agyLockedBadge = '1';
        badge.style.marginLeft = 'auto';
        badge.style.fontSize = '10px';
        badge.style.padding = '1px 6px';
        badge.style.borderRadius = '999px';
        badge.style.border = '1px solid currentColor';
        badge.style.opacity = '0.85';
        badge.style.flexShrink = '0';
        node.appendChild(badge);
      } else if (existingBadge.textContent !== reason) {
        existingBadge.textContent = reason;
      }
      if (!node.dataset.agyLockedHooked) {
        node.dataset.agyLockedHooked = '1';
        const block = (ev: Event) => {
          if (node.dataset.agyLockedModel === '1') {
            ev.preventDefault();
            ev.stopPropagation();
          }
        };
        node.addEventListener('pointerdown', block, true);
        node.addEventListener('mousedown', block, true);
        node.addEventListener('click', block, true);
      }
    } else if (node.dataset.agyLockedModel === '1') {
      delete node.dataset.agyLockedModel;
      node.removeAttribute('aria-disabled');
      node.removeAttribute('title');
      node.style.opacity = '';
      node.style.filter = '';
      node.style.cursor = '';
      existingBadge?.remove();
    }
  }
  function decorateModelPickerRow(node: HTMLElement): void {
    if (node.closest('#agy-modal-overlay, #agy-custom-models-section, #agy-omni-system-panel, [data-agy-no-auto-logo="1"]')) {
      return;
    }
    const label = (node.textContent || '').trim();
    if (!label || label.length > 140 || node.querySelector('h1,h2,h3,textarea,input')) return;
    applyLockedRowState(node, label);
    if (
      node.querySelector(
        '[data-agy-chatgpt-logo="1"], [data-agy-muse-logo="1"], [data-agy-claude-logo="1"], [data-agy-gemini-logo="1"], [data-agy-omni-logo="1"], [data-agy-chatgpt-composer-logo="1"], [data-agy-muse-composer-logo="1"], [data-agy-claude-composer-logo="1"], [data-agy-omni-composer-logo="1"]',
      )
    ) {
      return;
    }
    if (isChatGptLabel(label)) {
      insertPickerRowLogo(node, createChatGptLogo(15), isChatGptLabel);
    } else if (isClaudeLabel(label)) {
      insertPickerRowLogo(node, createClaudeLogo(15), isClaudeLabel);
    } else if (isMuseLabel(label)) {
      insertPickerRowLogo(node, createMuseLogo(15), isMuseLabel);
    } else if (isOmniSwarmLabel(label)) {
      insertPickerRowLogo(node, createOmniSwarmLogo(16), isOmniSwarmLabel);
    }
  }
  function decorateAllModelPickerLogos(): void {
    const containers = document.querySelectorAll<HTMLElement>(
      '[role="menu"], [role="listbox"], [data-radix-popper-content-wrapper], [role="dialog"]',
    );
    for (const container of containers) {
      if (
        !pickerVisible(container) ||
        container.closest('#agy-modal-overlay, #agy-custom-models-section, #agy-omni-system-panel')
      ) {
        continue;
      }
      const rows = Array.from(
        container.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemradio"], [role="option"], button, li'),
      ).filter(
        (node) =>
          !node.parentElement?.closest('[role="menuitem"], [role="menuitemradio"], [role="option"]') &&
          !node.closest('#agy-modal-overlay, #agy-custom-models-section, #agy-omni-system-panel, [data-agy-no-auto-logo="1"], .agy-model-search-box') &&
          !/^View\s+Usage/i.test(node.textContent?.trim() || ''),
      );
      for (const row of rows) {
        decorateModelPickerRow(row);
      }
    }
  }
  function decorateComposerOmniSwarmLogos(): void {
    decorateAllModelPickerLogos();
    const buttons = document.querySelectorAll<HTMLElement>(
      'button,[role="button"],[aria-haspopup="menu"],[aria-haspopup="listbox"]',
    );
    for (const btn of buttons) {
      if (
        btn.closest('#agy-custom-models-section,#agy-modal-overlay,#agy-omni-system-panel,[data-agy-no-auto-logo="1"],[role="menu"],[role="listbox"]')
      ) {
        continue;
      }
      if (
        btn.querySelector('[data-agy-chatgpt-logo="1"]:not([data-agy-chatgpt-composer-logo="1"]),[data-agy-muse-logo="1"]:not([data-agy-muse-composer-logo="1"]),[data-agy-claude-logo="1"]:not([data-agy-claude-composer-logo="1"]),[data-agy-gemini-logo="1"],[data-agy-omni-logo="1"]:not([data-agy-omni-composer-logo="1"])')
      ) {
        continue;
      }
      const label = (btn.textContent || '').trim();
      const existingOmni = btn.querySelector<HTMLElement>('[data-agy-omni-composer-logo="1"]');
      const existingGpt = btn.querySelector<SVGSVGElement | HTMLElement>('[data-agy-chatgpt-composer-logo="1"]');
      const existingMuse = btn.querySelector<SVGSVGElement | HTMLElement>('[data-agy-muse-composer-logo="1"]');
      const existingClaude = btn.querySelector<SVGSVGElement | HTMLElement>('[data-agy-claude-composer-logo="1"]');
      const canDecorate = label.length < 100 && !btn.querySelector('h1,h2,h3,p,textarea,input');
      if (isChatGptLabel(label) && canDecorate) {
        if (existingOmni) existingOmni.remove();
        if (existingMuse) existingMuse.remove();
        if (existingClaude) existingClaude.remove();
        if (!existingGpt) {
          const icon = createChatGptLogo(13);
          icon.dataset.agyChatgptComposerLogo = '1';
          const textTarget = Array.from(btn.querySelectorAll<HTMLElement>('span,div')).find(
            (el) => !el.children.length && isChatGptLabel(el.textContent || ''),
          );
          if (textTarget) textTarget.insertAdjacentElement('beforebegin', icon);
          else btn.insertAdjacentElement('afterbegin', icon);
        }
      } else if (isClaudeLabel(label) && canDecorate) {
        if (existingOmni) existingOmni.remove();
        if (existingGpt) existingGpt.remove();
        if (existingMuse) existingMuse.remove();
        if (!existingClaude) {
          const icon = createClaudeLogo(13);
          icon.dataset.agyClaudeComposerLogo = '1';
          const textTarget = Array.from(btn.querySelectorAll<HTMLElement>('span,div')).find(
            (el) => !el.children.length && isClaudeLabel(el.textContent || ''),
          );
          if (textTarget) textTarget.insertAdjacentElement('beforebegin', icon);
          else btn.insertAdjacentElement('afterbegin', icon);
        }
      } else if (isMuseLabel(label) && canDecorate) {
        if (existingOmni) existingOmni.remove();
        if (existingGpt) existingGpt.remove();
        if (existingClaude) existingClaude.remove();
        if (!existingMuse) {
          const icon = createMuseLogo(13);
          icon.dataset.agyMuseComposerLogo = '1';
          const textTarget = Array.from(btn.querySelectorAll<HTMLElement>('span,div')).find(
            (el) => !el.children.length && isMuseLabel(el.textContent || ''),
          );
          if (textTarget) textTarget.insertAdjacentElement('beforebegin', icon);
          else btn.insertAdjacentElement('afterbegin', icon);
        }
      } else if (isOmniSwarmLabel(label) && canDecorate) {
        if (existingGpt) existingGpt.remove();
        if (existingMuse) existingMuse.remove();
        if (existingClaude) existingClaude.remove();
        if (!existingOmni) {
          const img = createOmniSwarmLogo(14);
          img.style.width = '14px';
          img.style.height = '14px';
          img.dataset.agyOmniComposerLogo = '1';
          const textTarget = Array.from(btn.querySelectorAll<HTMLElement>('span,div')).find(
            (el) => !el.children.length && isOmniSwarmLabel(el.textContent || ''),
          );
          if (textTarget) textTarget.insertAdjacentElement('beforebegin', img);
          else btn.insertAdjacentElement('afterbegin', img);
        }
      } else {
        if (existingOmni) existingOmni.remove();
        if (existingGpt) existingGpt.remove();
        if (existingMuse) existingMuse.remove();
        if (existingClaude) existingClaude.remove();
      }
    }
  }
  // --- Native Omni System Settings Panel --------------------------------
  type OmniSubTabId = 'overview' | 'accounts' | 'providers' | 'routing' | 'security';
  const OMNI_SUBTABS: { id: OmniSubTabId; label: string }[] = [
    { id: 'overview', label: 'Overview & Engine' },
    { id: 'accounts', label: 'AI Accounts' },
    { id: 'providers', label: 'Custom Providers' },
    { id: 'routing', label: 'Routing & Subagents' },
    { id: 'security', label: 'Gateway & Security' },
  ];
  let activeOmniTab: OmniSubTabId = 'overview';
  let omniPanelActive = false;
  let omniTabRenderVersion = 0;
  const omniHiddenSiblings = new Map<HTMLElement, boolean>();

  function unwrapOmniPayload<T extends Record<string, unknown>>(raw: unknown): T {
    if (!raw || typeof raw !== 'object') return {} as T;
    const rec = raw as Record<string, unknown>;
    if (rec.data && typeof rec.data === 'object' && !Array.isArray(rec.data)) {
      return { ...rec, ...(rec.data as Record<string, unknown>) } as T;
    }
    return rec as T;
  }
  function findSettingsRoot(): HTMLElement | null {
    const settingsRoot = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[role="dialog"],[aria-modal="true"],.settings-modal-container,[data-testid="settings-view"],[data-testid="settings-panel"],[data-testid*="settings" i]',
      ),
    ).find(isSettingsSurface);
    const settingsRoute =
      /^\/settings(?:\/|$)/i.test(window.location.pathname) ||
      /^#\/?settings(?:\/|\?|$)/i.test(window.location.hash) ||
      /[?&]settings(?:=|&|$)/i.test(window.location.search);
    return settingsRoot || (settingsRoute ? document.body : null);
  }
  function findSettingsSidebar(root: HTMLElement): HTMLElement | null {
    const nativeSidebar = root.querySelector<HTMLElement>('[data-testid="settings-sidebar"]');
    if (
      nativeSidebar &&
      !nativeSidebar.closest('#agy-omni-system-panel, #agy-custom-models-section, #agy-modal-overlay')
    ) {
      return nativeSidebar;
    }
    const navCandidates = Array.from(root.querySelectorAll<HTMLElement>('nav, [role="tablist"], aside'));
    const navMatch = navCandidates.find((el) => {
      if (el.closest('#agy-omni-system-panel, #agy-custom-models-section, #agy-modal-overlay')) return false;
      const items = Array.from(el.querySelectorAll<HTMLElement>('button, [role="tab"], a')).filter(
        (item) => item.id !== 'agy-omni-nav-item',
      );
      return items.length >= 2;
    });
    if (navMatch) return navMatch;
    const knownNavRe = /^(General|Models?|Usage|MCP|Account|Appearance|Shortcuts|Extensions|Billing|Privacy|Editor|Agent|Notifications|Customizations)$/i;
    const buttons = Array.from(
      root.querySelectorAll<HTMLElement>('button[data-testid^="settings-nav-item-"], button, [role="tab"]'),
    ).filter(
      (btn) =>
        btn.id !== 'agy-omni-nav-item' &&
        !btn.closest('#agy-omni-system-panel, #agy-custom-models-section, #agy-modal-overlay') &&
        (btn.getAttribute('data-testid')?.startsWith('settings-nav-item-') ||
          knownNavRe.test((btn.textContent || '').trim())),
    );
    if (buttons.length >= 2) {
      let ancestor: HTMLElement | null = buttons[0].parentElement;
      while (ancestor && ancestor !== root) {
        if (buttons.every((btn) => ancestor!.contains(btn))) return ancestor;
        ancestor = ancestor.parentElement;
      }
    }
    return null;
  }
  function findSettingsContentPane(root: HTMLElement, sidebar: HTMLElement): HTMLElement {
    const scroller = root.querySelector<HTMLElement>('[data-testid="settings-main-scroller"]');
    if (scroller && !sidebar.contains(scroller)) {
      const growChild = Array.from(scroller.children).find(
        (child): child is HTMLElement =>
          child instanceof HTMLElement && child.id !== 'agy-omni-system-panel' && child.classList.contains('grow'),
      );
      return growChild || scroller;
    }
    let cur: HTMLElement | null = sidebar;
    while (cur && cur.parentElement && cur.parentElement !== root) {
      const sibling = Array.from(cur.parentElement.children).find(
        (child): child is HTMLElement =>
          child instanceof HTMLElement && child !== cur && !child.contains(sidebar) && child.id !== 'agy-modal-overlay',
      );
      if (sibling) return sibling;
      cur = cur.parentElement;
    }
    const directSibling = Array.from(root.children).find(
      (child): child is HTMLElement =>
        child instanceof HTMLElement &&
        child !== sidebar &&
        !child.contains(sidebar) &&
        child.id !== 'agy-modal-overlay',
    );
    if (directSibling) return directSibling;
    return root.querySelector<HTMLElement>('main, [role="tabpanel"], .overflow-y-auto') || root;
  }
  function clearDimmedNativeNavItems(): void {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-agy-omni-dimmed="1"]'))) {
      delete el.dataset.agyOmniDimmed;
    }
  }
  function clearOmniScrollHosts(): void {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-agy-omni-scroll-host="1"]'))) {
      delete el.dataset.agyOmniScrollHost;
    }
  }
  function ensureOmniScrollHost(contentPane: HTMLElement): HTMLElement {
    clearOmniScrollHosts();
    const scroller = contentPane.closest<HTMLElement>('[data-testid="settings-main-scroller"]') || contentPane;
    scroller.dataset.agyOmniScrollHost = '1';
    if (contentPane !== scroller) {
      contentPane.dataset.agyOmniScrollHost = '1';
    }
    return scroller;
  }
  function restoreOmniHiddenSiblings(): void {
    for (const [el, prevHidden] of omniHiddenSiblings.entries()) {
      if (el.isConnected) {
        el.hidden = prevHidden;
        delete el.dataset.agyOmniHidden;
      }
    }
    omniHiddenSiblings.clear();
    clearDimmedNativeNavItems();
    clearOmniScrollHosts();
  }
  function setOmniPanelVisible(active: boolean, contentPane: HTMLElement, panel: HTMLElement, sidebar?: HTMLElement): void {
    omniPanelActive = active;
    const navBtn = document.getElementById('agy-omni-nav-item');
    if (navBtn) {
      navBtn.dataset.active = active ? 'true' : 'false';
      if (active) navBtn.setAttribute('aria-current', 'page');
      else navBtn.removeAttribute('aria-current');
    }
    if (active) {
      clearDimmedNativeNavItems();
      if (sidebar) {
        for (const other of sidebar.querySelectorAll<HTMLElement>('button[aria-current="page"], button.bg-sidebar-secondary')) {
          if (other.id !== 'agy-omni-nav-item') other.dataset.agyOmniDimmed = '1';
        }
      }
      for (const child of Array.from(contentPane.children)) {
        if (!(child instanceof HTMLElement) || child === panel) continue;
        if (!omniHiddenSiblings.has(child)) omniHiddenSiblings.set(child, Boolean(child.hidden));
        child.hidden = true;
        child.dataset.agyOmniHidden = '1';
      }
      panel.hidden = false;
      const scroller = ensureOmniScrollHost(contentPane);
      scroller.scrollTop = 0;
      void renderOmniActiveSubTab().catch(() => {});
    } else {
      panel.hidden = true;
      restoreOmniHiddenSiblings();
    }
  }
  function createOmniBadge(text: string, tone: 'ok' | 'warn' | 'err' | 'accent' | 'neutral' = 'neutral'): HTMLElement {
    const cls = tone === 'neutral' ? 'agy-pool-badge' : `agy-pool-badge agy-omni-badge-${tone}`;
    return element('span', cls, text);
  }

  async function renderOmniOverviewTab(body: HTMLElement, status: HTMLElement, version: number): Promise<void> {
    if (typeof document === 'undefined' || !document || !body.isConnected) return;
    body.replaceChildren(element('div', 'agy-muted', 'Loading OmniSwarm engine status…'));
    const [engineRaw, gatewayRaw, quotaRaw] = await Promise.all([
      omniAPI.getEngineStatus().catch((err) => ({ status: 'error', error: String(err) }) as OmniEngineStatus),
      omniAPI.getGatewayStatus().catch((err) => ({ ok: false, error: String(err) }) as OmniGatewayStatus),
      omniAPI.getQuota(false).catch((err) => ({ ok: false, error: String(err) }) as OmniSwarmQuotaSnapshot),
    ]);
    if (typeof document === 'undefined' || !document || !body.isConnected || version !== omniTabRenderVersion) return;
    const engine = unwrapOmniPayload<OmniEngineStatus & Record<string, unknown>>(engineRaw);
    const gateway = unwrapOmniPayload<OmniGatewayStatus & Record<string, unknown>>(gatewayRaw);
    const quota = unwrapOmniPayload<OmniSwarmQuotaSnapshot & Record<string, unknown>>(quotaRaw);

    const frag = document.createDocumentFragment();

    // Engine status card
    const engineCard = element('div', 'agy-omni-card');
    const cardHead = element('div', 'agy-toolbar');
    const titleGroup = element('div', 'agy-actions');
    titleGroup.style.margin = '0';
    titleGroup.append(element('h3', '', 'OmniSwarm Engine'));
    const engineActions = element('div', 'agy-actions');
    engineActions.style.margin = '0';
    const doctorOut = element('div');
    doctorOut.style.marginTop = '12px';
    engineActions.append(
      button(
        'Restart Engine',
        async () => {
          setStatus(status, 'Restarting OmniSwarm engine…');
          const res = unwrapOmniPayload<Record<string, unknown>>(await omniAPI.restartEngine());
          if (res.error) setStatus(status, String(res.error), true);
          else setStatus(status, `Engine restarted (${String(res.status || 'running')}).`);
          await renderOmniOverviewTab(body, status, omniTabRenderVersion);
        },
        status,
        true,
      ),
      button(
        'Run Doctor',
        async () => {
          setStatus(status, 'Running OmniSwarm diagnostics…');
          const res = unwrapOmniPayload<OmniDoctorResult & Record<string, unknown>>(await omniAPI.runDoctor());
          const list = element('div', 'agy-group');
          list.style.marginTop = '8px';
          const checks = Array.isArray(res.checks) ? res.checks : [];
          if (checks.length) {
            for (const chk of checks) {
              const row = element('div', 'agy-row');
              const passed = chk.ok !== false && chk.status !== 'fail' && chk.status !== 'error';
              const info = element('div', 'agy-row-info');
              info.append(
                element('strong', '', chk.name || chk.id || 'Check'),
                element('div', 'agy-muted', chk.message || chk.detail || ''),
              );
              row.append(info, createOmniBadge(passed ? 'OK' : 'Issue', passed ? 'ok' : 'err'));
              list.append(row);
            }
          } else {
            const row = element('div', 'agy-row');
            row.append(
              element(
                'div',
                'agy-muted',
                res.summary || res.message || (res.ok === false ? res.error || 'Doctor failed.' : 'All checks passed.'),
              ),
            );
            list.append(row);
          }
          doctorOut.replaceChildren(list);
          setStatus(status, res.error ? String(res.error) : 'Diagnostics complete.', Boolean(res.error));
        },
        status,
      ),
      button(
        'Sync Models',
        async () => {
          setStatus(status, 'Syncing OmniSwarm models…');
          const res = unwrapOmniPayload<Record<string, unknown>>(await omniAPI.syncModels());
          if (res.error) setStatus(status, String(res.error), true);
          else setStatus(status, `Models synced${typeof res.count === 'number' ? ` (${res.count})` : ''}.`);
        },
        status,
      ),
    );
    cardHead.append(titleGroup, engineActions);
    engineCard.append(cardHead);
    if (engine.error) {
      engineCard.append(element('div', 'agy-status agy-error', String(engine.error)));
    }
    const kvGrid = element('div', 'agy-omni-kv-grid');
    const kvItems: [string, string][] = [
      ['Version', String(engine.version || '—')],
      ['Data Directory', String(engine.dataDir || '—')],
      ['Active Transport', String(gateway.active_transport || engine.active_transport || engine.activeTransport || '—')],
      [
        'Ports (GW / Admin / MCP)',
        `${engine.gatewayPort || gateway.gateway_port || 8081} / ${engine.adminPort || 8768} / ${engine.mcpPort || 8767}`,
      ],
    ];
    for (const [label, val] of kvItems) {
      const kv = element('div', 'agy-omni-kv');
      kv.append(element('div', 'agy-omni-kv-label', label), element('div', 'agy-omni-kv-val', val));
      kvGrid.append(kv);
    }
    engineCard.append(kvGrid, doctorOut);
    frag.append(engineCard);

    // Live 5-hour & weekly Quota Monitor card
    const quotaCard = element('div', 'agy-omni-card');
    const quotaHead = element('div', 'agy-toolbar');
    quotaHead.append(element('h3', '', 'Live 5-Hour & Weekly Quota Monitor'));
    const quotaBody = element('div', 'agy-omni-quota-list');
    const renderQuotaBody = (snap: OmniSwarmQuotaSnapshot) => {
      const qFrag = document.createDocumentFragment();
      if (!snap || snap.ok === false) {
        qFrag.append(
          element('div', 'agy-muted', snap?.error || 'Quota unavailable — start OmniSwarm engine or sign in an account.'),
        );
      } else if (!snap.accounts?.length) {
        qFrag.append(element('div', 'agy-muted', 'No AI accounts registered yet. Add Gemini, OpenAI, Claude, or Muse in AI Accounts.'));
      } else {
        for (const acc of snap.accounts) {
          const accCard = element('div', 'agy-omni-quota-acc');
          const accHead = element('div', 'agy-omni-quota-acc-head');
          const accProv = String(acc.provider || 'gemini').toLowerCase();
          const provBadge = element(
            'span',
            'agy-pool-badge agy-omni-tier-badge',
            accProv === 'openai' ? 'OPENAI' : accProv === 'claude' ? 'CLAUDE' : accProv === 'muse' ? 'MUSE' : 'GEMINI',
          );
          provBadge.style.background =
            accProv === 'openai'
              ? '#10A37F'
              : accProv === 'claude'
                ? '#D97757'
                : accProv === 'muse'
                  ? '#7C3AED'
                  : '#2563EB';
          provBadge.style.color = '#fff';
          accHead.append(
            createOmniAccountNameEl(acc.label, undefined, acc.id),
            provBadge,
            createOmniTierBadge(acc.realtime_quota?.subscription_tier, acc.tier, acc.label),
          );
          accCard.append(accHead);
          const rq = acc.realtime_quota;
          const fiveHourTitle =
            accProv === 'openai'
              ? 'ChatGPT Session Limit'
              : accProv === 'claude'
                ? 'Claude 5-Hour Limit Remaining'
                : accProv === 'muse'
                  ? 'Muse.ai Session Limit'
                  : 'Five Hour Limit Remaining';
          const weeklyTitle =
            accProv === 'openai'
              ? 'ChatGPT Plan Window Remaining'
              : accProv === 'claude'
                ? 'Claude 7-Day Limit Remaining'
                : 'Weekly Limit Remaining';
          const weeklyWinLabel = accProv === 'openai' ? 'plan window' : 'weekly';
          if (typeof rq?.five_hourly_pct === 'number') {
            renderOmniQuotaMeter(
              accCard,
              fiveHourTitle,
              rq.five_hourly_pct,
              accProv === 'gemini' ? '5-hour' : 'session',
              rq.five_hourly_resets_at,
              rq.five_hourly_remaining,
            );
          }
          if (typeof rq?.weekly_pct === 'number') {
            renderOmniQuotaMeter(
              accCard,
              weeklyTitle,
              rq.weekly_pct,
              weeklyWinLabel,
              rq.weekly_resets_at,
              rq.weekly_remaining,
            );
          }
          if (typeof rq?.five_hourly_pct !== 'number' && typeof rq?.weekly_pct !== 'number') {
            const emptyRow = element('div', 'agy-omni-limit-row');
            emptyRow.append(element('div', 'agy-muted', rq?.error || 'Click Refresh Quota to sync live limits.'));
            accCard.append(emptyRow);
          }
          qFrag.append(accCard);
        }
      }
      quotaBody.replaceChildren(qFrag);
    };
    quotaHead.append(
      button(
        'Refresh Quota',
        async () => {
          setStatus(status, 'Refreshing live quota…');
          const fresh = unwrapOmniPayload<OmniSwarmQuotaSnapshot & Record<string, unknown>>(await omniAPI.getQuota(true));
          renderQuotaBody(fresh);
          setStatus(
            status,
            fresh.ok === false ? fresh.error || 'Failed to refresh quota.' : 'Quota refreshed.',
            fresh.ok === false,
          );
        },
        status,
      ),
    );
    renderQuotaBody(quota);
    quotaCard.append(quotaHead, quotaBody);
    frag.append(quotaCard);
    body.replaceChildren(frag);
  }

  function openOmniAddCookieModal(onAdded: () => Promise<void>): void {
    const modal = openModal('Add Gemini Account Cookie');
    const labelInput = field(modal.body, 'Account Label', 'agy-omni-cookie-label', '');
    labelInput.placeholder = 'e.g. Personal Pro';
    const psid = field(modal.body, '__Secure-1PSID', 'agy-omni-cookie-1psid', '', 'password');
    const psidts = field(modal.body, '__Secure-1PSIDTS (optional)', 'agy-omni-cookie-1psidts', '', 'password');
    const psidcc = field(modal.body, '__Secure-1PSIDCC (optional)', 'agy-omni-cookie-1psidcc', '', 'password');
    const rawCookie = textAreaField(
      modal.body,
      'Or paste full Cookie header / JSON',
      'agy-omni-cookie-raw',
      '',
      '__Secure-1PSID=...; __Secure-1PSIDTS=...',
    );
    const actions = element('div', 'agy-actions');
    actions.append(
      button(
        'Add Account',
        async () => {
          const payload: Record<string, unknown> = {
            label: labelInput.value.trim() || undefined,
          };
          const rawVal = rawCookie.value.trim();
          const psidVal = psid.value.trim();
          const psidtsVal = psidts.value.trim();
          const psidccVal = psidcc.value.trim();
          if (rawVal) {
            payload.raw = rawVal;
            payload.cookie = rawVal;
            payload.cookies = rawVal;
          } else {
            const cookieParts: string[] = [];
            if (psidVal) cookieParts.push(`__Secure-1PSID=${psidVal}`);
            if (psidtsVal) cookieParts.push(`__Secure-1PSIDTS=${psidtsVal}`);
            if (psidccVal) cookieParts.push(`__Secure-1PSIDCC=${psidccVal}`);
            if (cookieParts.length > 0) {
              const assembled = cookieParts.join('; ');
              payload.raw = assembled;
              payload.cookie = assembled;
            }
          }
          if (psidVal) payload.secure_1psid = psidVal;
          if (psidtsVal) payload.secure_1psidts = psidtsVal;
          if (psidccVal) payload.secure_1psidcc = psidccVal;
          if (!payload.cookie && !payload.secure_1psid) {
            throw new Error('Provide __Secure-1PSID or a raw Cookie string.');
          }
          setStatus(modal.status, 'Adding Gemini account…');
          const res = unwrapOmniPayload<Record<string, unknown>>(await omniAPI.addCookieAccount(payload));
          if (res.ok === false || res.error) {
            throw new Error(String(res.error || 'Failed to add cookie account.'));
          }
          modal.close();
          await onAdded();
        },
        modal.status,
        true,
      ),
      button('Cancel', modal.close),
    );
    modal.body.append(actions);
  }

  async function renderOmniAccountsTab(body: HTMLElement, status: HTMLElement, version: number): Promise<void> {
    if (typeof document === 'undefined' || !document || !body.isConnected) return;
    body.replaceChildren(element('div', 'agy-muted', 'Loading connected AI accounts…'));
    const raw = await omniAPI
      .listAccounts()
      .catch((err) => ({ ok: false, error: String(err) }) as OmniAccountsListResult);
    if (typeof document === 'undefined' || !document || !body.isConnected || version !== omniTabRenderVersion) return;
    const res = unwrapOmniPayload<OmniAccountsListResult & Record<string, unknown>>(raw);
    const accounts = Array.isArray(res.accounts) ? res.accounts : [];

    const frag = document.createDocumentFragment();
    const toolbar = element('div', 'agy-toolbar');
    toolbar.append(element('h3', '', `Connected Accounts (${accounts.length})`));
    const actions = element('div', 'agy-actions');
    actions.style.margin = '0';
    const reload = async () => renderOmniAccountsTab(body, status, omniTabRenderVersion);

    let selectedProvider: 'gemini' | 'openai' | 'claude' | 'muse' = 'gemini';
    const pickerWrap = element('div', 'agy-omni-acc-row');
    pickerWrap.hidden = true;
    pickerWrap.style.flexDirection = 'column';
    pickerWrap.style.alignItems = 'stretch';
    pickerWrap.style.gap = '8px';
    pickerWrap.append(element('strong', '', 'Pilih Provider Sebelum Login'));
    const provGrid = element('div');
    provGrid.style.display = 'grid';
    provGrid.style.gridTemplateColumns = 'repeat(4, 1fr)';
    provGrid.style.gap = '6px';
    const provButtons: Array<{ id: 'gemini' | 'openai' | 'claude' | 'muse'; el: HTMLButtonElement; color: string }> = [];
    const provDefs: Array<{
      id: 'gemini' | 'openai' | 'claude' | 'muse';
      label: string;
      color: string;
      makeLogo: () => SVGSVGElement;
    }> = [
      { id: 'gemini', label: 'Gemini', color: '#2563EB', makeLogo: () => createGeminiLogo(15) },
      {
        id: 'openai',
        label: 'OpenAI',
        color: '#10A37F',
        makeLogo: () => {
          const icon = createChatGptLogo(15);
          icon.setAttribute('fill', '#10A37F');
          return icon;
        },
      },
      { id: 'claude', label: 'Claude', color: '#D97757', makeLogo: () => createClaudeLogo(15) },
      { id: 'muse', label: 'Muse', color: '#7C3AED', makeLogo: () => createMuseLogo(15) },
    ];
    const updateProvButtons = () => {
      for (const item of provButtons) {
        item.el.style.borderColor = item.id === selectedProvider ? item.color : '';
        item.el.style.fontWeight = item.id === selectedProvider ? '600' : '400';
      }
    };
    for (const def of provDefs) {
      const b = button('', () => {
        selectedProvider = def.id;
        updateProvButtons();
      });
      b.dataset.agyNoAutoLogo = '1';
      b.style.display = 'inline-flex';
      b.style.alignItems = 'center';
      b.style.justifyContent = 'center';
      b.style.gap = '6px';
      const logo = def.makeLogo();
      logo.style.marginRight = '0';
      b.append(logo, element('span', '', def.label));
      provButtons.push({ id: def.id, el: b, color: def.color });
      provGrid.append(b);
    }
    updateProvButtons();
    const labelInput = document.createElement('input');
    labelInput.type = 'text';
    labelInput.className = 'agy-input';
    labelInput.placeholder = 'Label akun opsional (mis. OpenAI Personal / Muse Utama)';
    const pickerActions = element('div', 'agy-actions');
    pickerActions.style.margin = '0';
    pickerActions.style.justifyContent = 'flex-end';
    pickerActions.append(
      button('Batal', () => {
        pickerWrap.hidden = true;
      }),
      button(
        'Lanjut Login Browser',
        async () => {
          const prov = selectedProvider;
          const label = labelInput.value.trim();
          setStatus(
            status,
            prov === 'muse'
              ? 'Opening isolated browser login for MUSE — sign in and it will link automatically (or close the window once signed in)…'
              : `Opening isolated browser login for ${prov.toUpperCase()} — finish signing in, then close the browser window to complete linking…`,
          );
          const out = unwrapOmniPayload<Record<string, unknown>>(
            await omniAPI.loginAccount({
              provider: prov,
              new_account: true,
              ...(label ? { label } : {}),
            }),
          );
          if (out.error || out.ok === false) {
            setStatus(status, String(out.error || `Browser login (${prov}) failed.`), true);
          } else {
            pickerWrap.hidden = true;
            setStatus(status, `New ${prov.toUpperCase()} account added & models synced to picker.`);
          }
          await reload();
        },
        status,
        true,
      ),
    );
    pickerWrap.append(provGrid, labelInput, pickerActions);

    actions.append(
      button(
        'Login via Browser',
        () => {
          pickerWrap.hidden = !pickerWrap.hidden;
        },
        status,
        true,
      ),
      button('Add Cookie', () => openOmniAddCookieModal(reload), status),
      button(
        'Verify All',
        async () => {
          setStatus(status, 'Verifying all accounts…');
          const out = unwrapOmniPayload<Record<string, unknown>>(await omniAPI.verifyAllAccounts());
          setStatus(status, out.error ? String(out.error) : 'Verification complete.', Boolean(out.error));
          await reload();
        },
        status,
      ),
      button('Refresh', reload, status),
    );
    toolbar.append(actions);
    frag.append(toolbar, pickerWrap);

    if (res.error) {
      frag.append(element('div', 'agy-status agy-error', String(res.error)));
    }
    const group = element('div', 'agy-group');
    if (!accounts.length) {
      const empty = element('div', 'agy-row');
      empty.append(element('div', 'agy-muted', 'No AI accounts connected yet. Click Login via Browser to choose Gemini, OpenAI, Claude, or Muse.'));
      group.append(empty);
    } else {
      for (const acc of accounts) {
        const enabled = acc.enabled !== false;
        const row = element('div', 'agy-omni-acc-row');
        row.dataset.enabled = String(enabled);
        row.dataset.accountId = acc.id;
        const info = element('div', 'agy-omni-acc-meta');
        const headLine = element('div', 'agy-omni-acc-head-row');
        const accProv = String((acc as { provider?: string }).provider || 'gemini').toLowerCase();
        const provBadge = element(
          'span',
          'agy-pool-badge agy-omni-tier-badge',
          accProv === 'openai' ? 'OPENAI' : accProv === 'claude' ? 'CLAUDE' : accProv === 'muse' ? 'MUSE' : 'GEMINI',
        );
        provBadge.style.background =
          accProv === 'openai'
            ? '#10A37F'
            : accProv === 'claude'
              ? '#D97757'
              : accProv === 'muse'
                ? '#7C3AED'
                : '#2563EB';
        provBadge.style.color = '#fff';
        headLine.append(
          createOmniAccountNameEl(acc.label, acc.email, acc.id),
          provBadge,
          createOmniTierBadge(acc.realtime_quota?.subscription_tier, acc.tier, acc.label),
        );
        info.append(headLine);
        const metaParts = [acc.email && acc.email !== acc.label ? acc.email : '', `ID: ${acc.id}`].filter(Boolean);
        if (acc.cooldown_remaining_secs && acc.cooldown_remaining_secs > 0) {
          metaParts.push(`Cooldown ${acc.cooldown_remaining_secs}s`);
        }
        if (acc.last_error) metaParts.push(`Last error: ${acc.last_error}`);
        info.append(element('div', 'agy-muted', metaParts.join(' · ')));

        const ctrl = element('div', 'agy-actions');
        ctrl.style.margin = '0';
        const concLabel = element('label', 'agy-muted', 'Concurrency');
        concLabel.style.display = 'inline-flex';
        concLabel.style.alignItems = 'center';
        concLabel.style.gap = '6px';
        const concInput = element('input', 'agy-omni-inline-num');
        concInput.type = 'number';
        concInput.min = '1';
        concInput.max = '16';
        concInput.value = String(acc.max_concurrency ?? 2);
        concInput.setAttribute('aria-label', `Concurrency for ${acc.label || acc.id}`);
        concInput.addEventListener('change', async () => {
          const val = Math.max(1, Math.min(16, Number.parseInt(concInput.value, 10) || 1));
          concInput.value = String(val);
          await omniAPI.patchAccount({ id: acc.id, max_concurrency: val });
          setStatus(status, `Updated concurrency for ${acc.label || acc.id} to ${val}.`);
        });
        concLabel.append(concInput);
        ctrl.append(
          concLabel,
          button(
            enabled ? 'Disable' : 'Enable',
            async () => {
              await omniAPI.patchAccount({ id: acc.id, enabled: !enabled });
              setStatus(status, `${enabled ? 'Disabled' : 'Enabled'} ${acc.label || acc.id}.`);
              await reload();
            },
            status,
          ),
          button(
            'Re-login',
            async () => {
              const accProvider = (acc as { provider?: string }).provider || 'gemini';
              setStatus(
                status,
                accProvider === 'muse'
                  ? `Opening browser re-login for ${acc.label || acc.id} — sign in and it will link automatically…`
                  : `Opening browser re-login for ${acc.label || acc.id} — finish signing in, then close the browser window…`,
              );
              const out = unwrapOmniPayload<Record<string, unknown>>(
                await omniAPI.loginAccount({
                  account_id: acc.id,
                  provider: accProvider,
                }),
              );
              if (out.error || out.ok === false) {
                setStatus(status, String(out.error || 'Browser re-login failed.'), true);
              } else {
                setStatus(status, `Re-authenticated ${acc.label || acc.id}.`);
              }
              await reload();
            },
            status,
          ),
          button(
            'Sync',
            async () => {
              await omniAPI.syncAccount(acc.id);
              setStatus(status, `Synced ${acc.label || acc.id}.`);
              await reload();
            },
            status,
          ),
          button(
            'Clear Cooldown',
            async () => {
              await omniAPI.clearCooldown(acc.id);
              setStatus(status, `Cleared cooldown for ${acc.label || acc.id}.`);
              await reload();
            },
            status,
          ),
          button(
            'Delete',
            async () => {
              await omniAPI.deleteAccount(acc.id);
              setStatus(status, `Deleted account ${acc.label || acc.id}.`);
              await reload();
            },
            status,
          ),
        );
        row.append(info, ctrl);
        group.append(row);
      }
    }
    frag.append(group);
    body.replaceChildren(frag);
  }

  async function renderOmniProvidersTab(body: HTMLElement, status: HTMLElement, version: number): Promise<void> {
    if (typeof document === 'undefined' || !document || !body.isConnected) return;
    body.replaceChildren(element('div', 'agy-muted', 'Loading custom providers…'));
    const raw = await omniAPI.listProviders().catch((err) => ({ ok: false, error: String(err) }));
    if (typeof document === 'undefined' || !document || !body.isConnected || version !== omniTabRenderVersion) return;
    const res = unwrapOmniPayload<{
      ok?: boolean;
      providers?: OmniCustomProvider[];
      error?: string;
    } & Record<string, unknown>>(raw);
    const providers = Array.isArray(res.providers) ? res.providers : [];
    const reload = async () => renderOmniProvidersTab(body, status, omniTabRenderVersion);

    const frag = document.createDocumentFragment();
    const toolbar = element('div', 'agy-toolbar');
    toolbar.append(element('h3', '', `Custom Providers (BYOK · ${providers.length})`));
    const editorHost = element('div');

    const openProviderForm = (existing?: OmniCustomProvider) => {
      const card = element('div', 'agy-omni-card');
      card.id = 'agy-omni-provider-form';
      card.append(element('h3', '', existing ? `Edit Provider: ${existing.name}` : 'Add Custom Provider'));
      const grid = element('div', 'agy-grid');
      grid.style.marginTop = '12px';
      const nameInput = field(grid, 'Provider Name', 'agy-omni-prov-name', existing?.name || '');
      nameInput.placeholder = 'e.g. OpenRouter or DeepSeek';
      const wireSelect = selectField(
        grid,
        'Wire API',
        'agy-omni-prov-wire',
        [
          ['auto', 'Auto-detect'],
          ['openai', 'OpenAI-compatible'],
          ['anthropic', 'Anthropic'],
          ['gemini', 'Google Gemini'],
        ],
        existing?.wire_api || 'auto',
      );
      card.append(grid);
      const urlInput = field(card, 'Base URL', 'agy-omni-prov-url', existing?.base_url || '');
      urlInput.placeholder = 'https://openrouter.ai/api/v1';
      const keyInput = field(card, 'API Key (supports env:VAR_NAME)', 'agy-omni-prov-key', '', 'text');
      keyInput.placeholder = existing?.api_key_masked
        ? `Current: ${existing.api_key_masked} (leave blank to keep, or enter env:VAR_NAME)`
        : 'sk-... or env:OPENROUTER_API_KEY';
      const enabledWrap = element('label', 'agy-omni-toggle');
      const enabledChk = element('input');
      enabledChk.type = 'checkbox';
      enabledChk.checked = existing?.enabled !== false;
      enabledWrap.append(enabledChk, element('span', '', 'Enable this provider in OmniSwarm Gateway'));
      card.append(enabledWrap);

      const selectedModels = new Set<string>(existing?.models || []);
      const knownModels = new Set<string>([...(existing?.models || []), ...(existing?.scanned_models || [])]);
      const modelsBox = element('div', 'agy-discovery');
      const renderModelToggles = () => {
        const mFrag = document.createDocumentFragment();
        if (!knownModels.size) {
          mFrag.append(
            element('div', 'agy-muted', 'Click "Scan Models from API Key" to discover models, or enter model IDs below.'),
          );
        } else {
          for (const modelId of Array.from(knownModels)) {
            const row = element('label', 'agy-choice');
            const cb = element('input');
            cb.type = 'checkbox';
            cb.checked = selectedModels.has(modelId);
            cb.addEventListener('change', () => {
              if (cb.checked) selectedModels.add(modelId);
              else selectedModels.delete(modelId);
            });
            row.append(cb, element('span', 'agy-omni-code', modelId));
            mFrag.append(row);
          }
        }
        modelsBox.replaceChildren(mFrag);
      };
      renderModelToggles();

      const customModelInput = field(
        card,
        'Manual Model IDs (comma-separated, optional)',
        'agy-omni-prov-manual-models',
        '',
      );
      customModelInput.placeholder = 'deepseek-chat, deepseek-reasoner';
      card.append(modelsBox);

      const formActions = element('div', 'agy-actions');
      formActions.append(
        button(
          'Scan Models from API Key',
          async () => {
            const baseUrl = urlInput.value.trim();
            if (!baseUrl) throw new Error('Enter a Base URL before scanning models.');
            setStatus(status, 'Scanning provider models…');
            const scanRes = unwrapOmniPayload<{
              ok?: boolean;
              models?: (OmniScannedModel | string)[];
              error?: string;
            } & Record<string, unknown>>(
              await omniAPI.scanProviderModels({
                id: existing?.id,
                base_url: baseUrl,
                api_key: keyInput.value.trim() || undefined,
                wire_api: wireSelect.value,
              }),
            );
            if (scanRes.ok === false || scanRes.error) {
              throw new Error(String(scanRes.error || 'Model scan failed.'));
            }
            const list = Array.isArray(scanRes.models) ? scanRes.models : [];
            for (const entry of list) {
              const id = typeof entry === 'string' ? entry : entry.id;
              if (id) {
                knownModels.add(id);
                selectedModels.add(id);
              }
            }
            renderModelToggles();
            setStatus(status, `Found ${list.length} model${list.length === 1 ? '' : 's'}.`);
          },
          status,
        ),
        button(
          'Save Provider',
          async () => {
            const name = nameInput.value.trim();
            const baseUrl = urlInput.value.trim();
            if (!name || !baseUrl) throw new Error('Provider Name and Base URL are required.');
            for (const extra of customModelInput.value
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)) {
              selectedModels.add(extra);
            }
            const payload: OmniCustomProvider = {
              id: existing?.id,
              name,
              base_url: baseUrl,
              wire_api: wireSelect.value,
              enabled: enabledChk.checked,
              models: Array.from(selectedModels),
            };
            if (keyInput.value.trim()) payload.api_key = keyInput.value.trim();
            const saved = unwrapOmniPayload<Record<string, unknown>>(await omniAPI.upsertProvider(payload));
            if (saved.ok === false || saved.error) {
              throw new Error(String(saved.error || 'Failed to save provider.'));
            }
            setStatus(status, `Saved provider ${name}.`);
            await reload();
          },
          status,
          true,
        ),
        button('Cancel', () => editorHost.replaceChildren()),
      );
      card.append(formActions);
      editorHost.replaceChildren(card);
    };

    const topActions = element('div', 'agy-actions');
    topActions.style.margin = '0';
    topActions.append(button('Add Provider', () => openProviderForm(), status, true), button('Refresh', reload, status));
    toolbar.append(topActions);
    frag.append(toolbar, editorHost);

    if (res.error) frag.append(element('div', 'agy-status agy-error', String(res.error)));
    const group = element('div', 'agy-group');
    if (!providers.length) {
      const empty = element('div', 'agy-row');
      empty.append(
        element(
          'div',
          'agy-muted',
          'No custom BYOK providers configured yet. Click Add Provider to connect OpenRouter, DeepSeek, or any OpenAI/Anthropic/Gemini endpoint.',
        ),
      );
      group.append(empty);
    } else {
      for (const prov of providers) {
        const row = element('div', 'agy-row');
        row.dataset.enabled = String(prov.enabled !== false);
        const info = element('div', 'agy-row-info');
        const titleRow = element('div', 'agy-actions');
        titleRow.style.margin = '0 0 4px 0';
        titleRow.append(
          element('strong', '', prov.name),
          createOmniBadge(prov.wire_api || 'auto'),
          createOmniBadge(prov.enabled !== false ? 'Enabled' : 'Disabled', prov.enabled !== false ? 'ok' : 'err'),
          createOmniBadge(`${prov.models?.length || 0} models`),
        );
        info.append(
          titleRow,
          element('div', 'agy-muted', `${prov.base_url}${prov.api_key_masked ? ` · Key: ${prov.api_key_masked}` : ''}`),
        );
        const rowActions = element('div', 'agy-actions');
        rowActions.style.margin = '0';
        rowActions.append(
          button('Edit', () => openProviderForm(prov), status),
          button(
            'Delete',
            async () => {
              if (!prov.id) return;
              await omniAPI.deleteProvider(prov.id);
              setStatus(status, `Deleted provider ${prov.name}.`);
              await reload();
            },
            status,
          ),
        );
        row.append(info, rowActions);
        group.append(row);
      }
    }
    frag.append(group);
    body.replaceChildren(frag);
  }

  async function renderOmniRoutingTab(body: HTMLElement, status: HTMLElement, version: number): Promise<void> {
    if (typeof document === 'undefined' || !document || !body.isConnected) return;
    body.replaceChildren(element('div', 'agy-muted', 'Loading routing & subagent settings…'));
    const raw = await omniAPI.getRouting().catch((err) => ({ ok: false, error: String(err) }) as OmniRoutingConfig);
    if (typeof document === 'undefined' || !document || !body.isConnected || version !== omniTabRenderVersion) return;
    const res = unwrapOmniPayload<OmniRoutingConfig & Record<string, unknown>>(raw);
    const settings = res.settings || res;
    const typeMap: Record<string, string> = { ...(settings.subagentTypeMap || {}) };
    const tierMap: Record<string, string> = { ...(settings.subagentTierMap || {}) };
    const overflowVal = String(settings.nativeOverflowModel || '');
    const hybridVal = Boolean(settings.omniHybridCursor);
    const strategyVal = String(res.routing_strategy || res.routingStrategy || 'round_robin');

    const frag = document.createDocumentFragment();
    if (res.error) frag.append(element('div', 'agy-status agy-error', String(res.error)));

    // Subagent Type Map Card
    const typeCard = element('div', 'agy-omni-card');
    const typeHead = element('div', 'agy-toolbar');
    typeHead.append(element('h3', '', 'Subagent Type Routing (subagentTypeMap)'));
    const typeRowsHost = element('div');
    const typeEntries: { key: string; value: string }[] = Object.entries(typeMap).map(([key, value]) => ({
      key,
      value,
    }));
    if (!typeEntries.length) {
      typeEntries.push({ key: '*', value: 'models/omniswarm-helium-task' });
    }
    const renderTypeRows = () => {
      const rFrag = document.createDocumentFragment();
      typeEntries.forEach((entry, idx) => {
        const row = element('div', 'agy-omni-rule-row');
        const keyInput = element('input');
        keyInput.type = 'text';
        keyInput.value = entry.key;
        keyInput.placeholder = '* or browser';
        keyInput.setAttribute('aria-label', `Subagent type ${idx + 1}`);
        keyInput.addEventListener('input', () => {
          entry.key = keyInput.value;
        });
        const valInput = element('input');
        valInput.type = 'text';
        valInput.value = entry.value;
        valInput.placeholder = 'models/omniswarm-helium-task';
        valInput.setAttribute('aria-label', `Subagent target model ${idx + 1}`);
        valInput.addEventListener('input', () => {
          entry.value = valInput.value;
        });
        row.append(
          keyInput,
          valInput,
          button('Remove', () => {
            typeEntries.splice(idx, 1);
            renderTypeRows();
          }),
        );
        rFrag.append(row);
      });
      typeRowsHost.replaceChildren(rFrag);
    };
    renderTypeRows();
    typeHead.append(
      button('Add Rule', () => {
        typeEntries.push({ key: '', value: '' });
        renderTypeRows();
      }),
    );
    typeCard.append(
      typeHead,
      element('p', 'agy-muted', 'Map subagent types (or wildcard * -> models/omniswarm-helium-task) to saved models or inherit.'),
      typeRowsHost,
    );
    frag.append(typeCard);

    // Subagent Tier Map Card
    const tierCard = element('div', 'agy-omni-card');
    tierCard.append(element('h3', '', 'Subagent Tier Overrides (subagentTierMap)'));
    const tierGrid = element('div', 'agy-grid');
    tierGrid.style.marginTop = '10px';
    const tierInputs: Record<string, HTMLInputElement> = {};
    for (const tier of ['inherit', 'flash_lite', 'flash', 'pro']) {
      const inp = field(tierGrid, `Tier: ${tier}`, `agy-omni-tier-${tier}`, tierMap[tier] || '');
      inp.placeholder = 'Optional custom model name';
      tierInputs[tier] = inp;
    }
    tierCard.append(tierGrid);
    frag.append(tierCard);

    // Overflow, Strategy & Hybrid Delta Session Card
    const advCard = element('div', 'agy-omni-card');
    advCard.append(element('h3', '', 'Gateway Routing & Hybrid Delta Sessions'));
    const advGrid = element('div', 'agy-grid');
    advGrid.style.marginTop = '10px';
    const overflowInput = field(advGrid, 'Native Overflow Model', 'agy-omni-overflow-model', overflowVal);
    overflowInput.placeholder = 'models/omniswarm-helium-task';
    const strategySelect = selectField(
      advGrid,
      'OmniSwarm Account Strategy',
      'agy-omni-routing-strategy',
      [
        ['round_robin', 'Round Robin'],
        ['least_used', 'Least Used'],
        ['sticky', 'Sticky'],
        ['priority', 'Priority'],
        ['random', 'Random'],
        ['pinned', 'Pinned'],
      ],
      strategyVal,
    );
    advCard.append(advGrid);

    const hybridLabel = element('label', 'agy-omni-toggle');
    const hybridChk = element('input');
    hybridChk.type = 'checkbox';
    hybridChk.id = 'agy-omni-hybrid-cursor';
    hybridChk.checked = hybridVal;
    const hybridDesc = element('div');
    hybridDesc.append(
      element('strong', '', 'Hybrid Delta Session (x-omni-use-cursor: 1)'),
      element(
        'div',
        'agy-muted',
        'Reuses server-side Gemini conversation cursors so multi-turn chats only transmit the latest delta turn.',
      ),
    );
    hybridLabel.append(hybridChk, hybridDesc);
    advCard.append(hybridLabel);

    const saveRow = element('div', 'agy-actions');
    saveRow.append(
      button(
        'Save Routing',
        async () => {
          const nextTypeMap: Record<string, string> = {};
          for (const entry of typeEntries) {
            const k = entry.key.trim().toLowerCase();
            const v = entry.value.trim();
            if (k && v) nextTypeMap[k] = v;
          }
          const nextTierMap: Record<string, string> = {};
          for (const [tier, inp] of Object.entries(tierInputs)) {
            if (inp.value.trim()) nextTierMap[tier] = inp.value.trim();
          }
          const payload = {
            subagentTypeMap: nextTypeMap,
            subagentTierMap: nextTierMap,
            nativeOverflowModel: overflowInput.value.trim() || undefined,
            omniHybridCursor: hybridChk.checked,
            routing_strategy: strategySelect.value,
          };
          const saved = unwrapOmniPayload<Record<string, unknown>>(await omniAPI.saveRouting(payload));
          if (saved.ok === false || saved.error) {
            throw new Error(String(saved.error || 'Failed to save routing configuration.'));
          }
          setStatus(status, 'Routing & subagent settings saved.');
        },
        status,
        true,
      ),
    );
    advCard.append(saveRow);
    frag.append(advCard);
    body.replaceChildren(frag);
  }

  async function renderOmniSecurityTab(body: HTMLElement, status: HTMLElement, version: number): Promise<void> {
    if (typeof document === 'undefined' || !document || !body.isConnected) return;
    body.replaceChildren(element('div', 'agy-muted', 'Loading gateway & security status…'));
    const [raw, rawMuseBridge] = await Promise.all([
      omniAPI
        .getSecurityStatus()
        .catch((err) => ({ ok: false, error: String(err) }) as OmniSecurityStatus),
      omniAPI
        .getMuseBridgeStatus()
        .catch((err) => ({ ok: false, error: String(err) }) as OmniMuseBridgeStatus),
    ]);
    if (typeof document === 'undefined' || !document || !body.isConnected || version !== omniTabRenderVersion) return;
    const sec = unwrapOmniPayload<OmniSecurityStatus & Record<string, unknown>>(raw);
    const museBr = unwrapOmniPayload<OmniMuseBridgeStatus & Record<string, unknown>>(rawMuseBridge);
    const reload = async () => renderOmniSecurityTab(body, status, omniTabRenderVersion);

    const frag = document.createDocumentFragment();
    if (sec.error) frag.append(element('div', 'agy-status agy-error', String(sec.error)));

    // Loopback Ports Card
    const portsCard = element('div', 'agy-omni-card');
    portsCard.append(element('h3', '', 'Loopback 127.0.0.1 Bindings'));
    const gwPort = sec.ports?.gateway || sec.gatewayPort || 8081;
    const admPort = sec.ports?.admin || sec.adminPort || 8768;
    const mcpPort = sec.ports?.mcp || sec.mcpPort || 8767;
    const kvGrid = element('div', 'agy-omni-kv-grid');
    for (const [label, addr] of [
      ['Gateway API', `127.0.0.1:${gwPort}`],
      ['Admin API', `127.0.0.1:${admPort}`],
      ['MCP Server', `127.0.0.1:${mcpPort}`],
      ['Exposure Mode', String(sec.mcp_hardening?.exposure_mode || 'loopback_only')],
    ]) {
      const kv = element('div', 'agy-omni-kv');
      kv.append(element('div', 'agy-omni-kv-label', label), element('div', 'agy-omni-kv-val', addr));
      kvGrid.append(kv);
    }
    portsCard.append(kvGrid);
    frag.append(portsCard);

    // Masked Tokens Card
    const tokensCard = element('div', 'agy-omni-card');
    const tokHead = element('div', 'agy-toolbar');
    tokHead.append(
      element('h3', '', 'Local Access Tokens'),
      button(
        'Rotate MCP Token',
        async () => {
          setStatus(status, 'Rotating MCP token…');
          const out = unwrapOmniPayload<Record<string, unknown>>(await omniAPI.rotateMcpToken({}));
          if (out.ok === false || out.error) throw new Error(String(out.error || 'Failed to rotate MCP token.'));
          setStatus(status, 'MCP token rotated.');
          await reload();
        },
        status,
      ),
    );
    tokensCard.append(tokHead);
    const tokenList = element('div', 'agy-group');
    tokenList.style.marginTop = '8px';
    const tokenRows: { kind: 'gateway' | 'admin' | 'mcp'; label: string; masked: string }[] = [
      {
        kind: 'gateway',
        label: 'Gateway Bearer Token',
        masked: sec.tokens?.gateway || sec.gatewayTokenMasked || '••••••••',
      },
      { kind: 'admin', label: 'Admin API Token', masked: sec.tokens?.admin || sec.adminTokenMasked || '••••••••' },
      { kind: 'mcp', label: 'MCP Bridge Token', masked: sec.tokens?.mcp || sec.mcpTokenMasked || '••••••••' },
    ];
    for (const item of tokenRows) {
      const row = element('div', 'agy-row');
      const info = element('div', 'agy-row-info');
      info.append(element('strong', '', item.label), element('div', 'agy-muted', item.masked));
      row.append(
        info,
        button(
          'Copy',
          async () => {
            const out = unwrapOmniPayload<Record<string, unknown>>(await omniAPI.copySecurityToken(item.kind));
            if (out.ok === false || out.error) throw new Error(String(out.error || 'Failed to copy token.'));
            setStatus(status, `Copied ${item.label} to clipboard.`);
          },
          status,
        ),
      );
      tokenList.append(row);
    }
    tokensCard.append(tokenList);
    frag.append(tokensCard);

    // Muse MCP Bridge (Official Connector + Virtual IDE Relay + Live Progress) Card
    const museCard = element('div', 'agy-omni-card');
    museCard.id = 'agy-omni-muse-bridge-card';
    const museEnabled = Boolean(museBr.enabled);
    const museState = String(museBr.state || (museEnabled ? 'listening' : 'offline'));
    const museExecMode = String(museBr.execution_mode || 'native_ide_relay');
    const museTransport = String(museBr.transport || 'cloudflare');

    const museHead = element('div', 'agy-toolbar');
    const museTitleWrap = element('div');
    museTitleWrap.style.display = 'flex';
    museTitleWrap.style.alignItems = 'center';
    museTitleWrap.style.gap = '8px';
    museTitleWrap.append(createMuseLogo(16), element('h3', '', 'Muse MCP Bridge'));

    const museBadgeLabel =
      museState === 'connected'
        ? 'Connected by Muse'
        : museState === 'listening'
          ? 'Listening'
          : museState === 'starting'
            ? 'Starting'
            : 'Offline';
    const museBadge = element('span', 'agy-omni-load-badge', museBadgeLabel);
    museBadge.id = 'agy-omni-muse-bridge-badge';
    museBadge.dataset.level =
      museState === 'connected' || museState === 'listening'
        ? 'ok'
        : museState === 'starting'
          ? 'warn'
          : 'neutral';

    const pairingStatus = String(museBr.pairing_status || (museBr.paired ? 'paired' : 'unpaired'));
    const pairingInProgress = Boolean(museBr.pairing_in_progress);
    const pairingStage = String(museBr.pairing_stage || '');
    const pairingError = museBr.pairing_error ? String(museBr.pairing_error) : '';

    const pairBadgeText =
      pairingStatus === 'paired'
        ? 'Paired ✓'
        : pairingStatus === 'pairing'
          ? 'Pairing…'
          : pairingStatus === 'awaiting_handshake'
            ? 'Awaiting Handshake'
            : pairingStatus === 'failed'
              ? 'Pair Failed'
              : 'Not Paired';
    const pairBadge = element('span', 'agy-omni-load-badge', pairBadgeText);
    pairBadge.id = 'agy-omni-muse-pair-badge';
    pairBadge.dataset.level =
      pairingStatus === 'paired'
        ? 'ok'
        : pairingStatus === 'pairing' || pairingStatus === 'awaiting_handshake'
          ? 'warn'
          : pairingStatus === 'failed'
            ? 'critical'
            : 'neutral';

    const museBadgesWrap = element('div');
    museBadgesWrap.style.display = 'flex';
    museBadgesWrap.style.alignItems = 'center';
    museBadgesWrap.style.gap = '6px';
    museBadgesWrap.append(pairBadge, museBadge);
    museHead.append(museTitleWrap, museBadgesWrap);
    museCard.append(museHead);

    museCard.append(
      element(
        'div',
        'agy-muted',
        'Connects Muse (Meta Hatch) via its official Custom MCP Connector with SSE progress keep-alive (>70s approval window), agy_batch super-tool, and live progress capture in Antigravity.',
      ),
    );

    const pairBanner = element('div', 'agy-omni-alert-banner');
    pairBanner.id = 'agy-omni-muse-pair-progress';
    pairBanner.style.marginTop = '8px';
    const pairBannerTitle = element('strong', '', '');
    const pairBannerBody = element('div', '', '');
    pairBanner.append(pairBannerTitle, pairBannerBody);
    museCard.append(pairBanner);

    let autoPairBtnRef: HTMLButtonElement | null = null;
    let pairAllBtnRef: HTMLButtonElement | null = null;
    let museAccountSelectRef: HTMLSelectElement | null = null;
    let museAccountsSummaryRef: HTMLElement | null = null;
    const logWrap = element('div', 'agy-group');
    logWrap.id = 'agy-omni-muse-recent-events';
    logWrap.style.marginTop = '10px';
    logWrap.append(element('strong', '', 'Recent Muse Bridge Activity'));
    const logList = element('div');
    logWrap.append(logList);

    const syncMuseAccountSelector = (accounts: OmniMuseAccountItem[] | undefined) => {
      const enabledAccs = Array.isArray(accounts) ? accounts.filter((a) => a.enabled !== false) : [];
      if (museAccountSelectRef) {
        const prev = museAccountSelectRef.value;
        const optFrag = document.createDocumentFragment();
        for (const acc of enabledAccs) {
          const opt = element('option');
          opt.value = acc.id;
          const lbl = acc.label && acc.label.trim() ? acc.label.trim() : acc.id;
          opt.textContent = `${lbl} (${acc.paired ? 'Paired ✓' : 'Not Paired'})`;
          optFrag.append(opt);
        }
        museAccountSelectRef.replaceChildren(optFrag);
        if (prev && enabledAccs.some((a) => a.id === prev)) {
          museAccountSelectRef.value = prev;
        }
      }
      if (museAccountsSummaryRef) {
        if (enabledAccs.length > 0) {
          const pairedCnt = enabledAccs.filter((a) => a.paired).length;
          museAccountsSummaryRef.textContent = `Muse Accounts Paired: ${pairedCnt}/${enabledAccs.length}`;
        } else {
          museAccountsSummaryRef.textContent = 'No enabled Muse account in AI Accounts';
        }
      }
    };

    const applyMuseLiveSnapshot = (snap: OmniMuseBridgeStatus & Record<string, unknown>) => {
      const st = String(snap.state || (snap.enabled ? 'listening' : 'offline'));
      museBadge.textContent =
        st === 'connected'
          ? 'Connected by Muse'
          : st === 'listening'
            ? 'Listening'
            : st === 'starting'
              ? 'Starting'
              : 'Offline';
      museBadge.dataset.level =
        st === 'connected' || st === 'listening' ? 'ok' : st === 'starting' ? 'warn' : 'neutral';

      const pStatus = String(snap.pairing_status || (snap.paired ? 'paired' : 'unpaired'));
      const pBusy = Boolean(snap.pairing_in_progress);
      const pStage = String(snap.pairing_stage || '');
      const pErr = snap.pairing_error ? String(snap.pairing_error) : '';

      pairBadge.textContent =
        pStatus === 'paired'
          ? 'Paired ✓'
          : pStatus === 'pairing'
            ? 'Pairing…'
            : pStatus === 'awaiting_handshake'
              ? 'Awaiting Handshake'
              : pStatus === 'failed'
                ? 'Pair Failed'
                : 'Not Paired';
      pairBadge.dataset.level =
        pStatus === 'paired'
          ? 'ok'
          : pStatus === 'pairing' || pStatus === 'awaiting_handshake'
            ? 'warn'
            : pStatus === 'failed'
              ? 'critical'
              : 'neutral';

      const showBanner = pBusy || pStatus === 'awaiting_handshake' || Boolean(pErr);
      pairBanner.hidden = !showBanner;
      if (showBanner) {
        pairBanner.dataset.level = pErr ? 'critical' : 'warn';
        pairBannerTitle.textContent = pBusy
          ? 'Auto-Pair In Progress'
          : pErr
            ? 'Auto-Pair Failed'
            : 'Vault Submitted — Waiting for Muse Handshake';
        pairBannerBody.textContent = pErr || pStage || 'Working on Muse connector pairing…';
      }

      if (autoPairBtnRef) {
        autoPairBtnRef.disabled = pBusy;
        autoPairBtnRef.textContent = pBusy
          ? 'Pairing in Progress…'
          : pStatus === 'paired'
            ? 'Re-Pair to Muse (1-Click)'
            : 'Auto-Pair to Muse (1-Click)';
      }
      if (pairAllBtnRef) {
        pairAllBtnRef.disabled = pBusy;
        pairAllBtnRef.textContent = pBusy ? 'Pairing All…' : 'Pair All Muse Accounts';
      }
      if (Array.isArray(snap.muse_accounts)) {
        syncMuseAccountSelector(snap.muse_accounts);
      }

      const evs = Array.isArray(snap.recent_events) ? snap.recent_events.slice(-6).reverse() : [];
      logWrap.hidden = evs.length === 0;
      if (evs.length > 0) {
        const listFrag = document.createDocumentFragment();
        for (const ev of evs) {
          const line = element('div', 'agy-muted');
          line.style.fontSize = '11px';
          line.style.marginTop = '3px';
          const timeStr = ev.ts_ms ? new Date(ev.ts_ms).toLocaleTimeString() : '';
          const hbInfo = ev.heartbeats ? ` · ${ev.heartbeats} SSE hb` : '';
          line.textContent = `${timeStr ? `[${timeStr}] ` : ''}${ev.summary || ev.kind || 'event'}${hbInfo}`;
          listFrag.append(line);
        }
        logList.replaceChildren(listFrag);
      }

      return { pStatus, pBusy, enabled: Boolean(snap.enabled) };
    };

    let musePollTimer: number | null = null;
    const startMusePairPoll = () => {
      if (musePollTimer !== null) return;
      const tick = async () => {
        musePollTimer = null;
        if (!museCard.isConnected || version !== omniTabRenderVersion) return;
        const latestRaw = await omniAPI.getMuseBridgeStatus().catch(() => null);
        if (!museCard.isConnected || version !== omniTabRenderVersion || !latestRaw) return;
        const latest = unwrapOmniPayload<OmniMuseBridgeStatus & Record<string, unknown>>(latestRaw);
        const cur = applyMuseLiveSnapshot(latest);
        if (cur.pBusy || (cur.enabled && cur.pStatus === 'awaiting_handshake')) {
          musePollTimer = window.setTimeout(() => {
            void tick();
          }, 1500);
        }
      };
      musePollTimer = window.setTimeout(() => {
        void tick();
      }, 1500);
    };

    const matchingTunnelErr =
      museBr.tunnel?.mode && String(museBr.tunnel.mode).toLowerCase() === museTransport.toLowerCase()
        ? museBr.tunnel?.error
        : null;
    if (museBr.error || museBr.edge_error || matchingTunnelErr) {
      const errBox = element('div', 'agy-omni-alert-banner');
      errBox.dataset.level = 'warn';
      errBox.style.marginTop = '8px';
      errBox.textContent = String(museBr.error || museBr.edge_error || matchingTunnelErr);
      museCard.append(errBox);
    }

    const museKv = element('div', 'agy-omni-kv-grid');
    museKv.style.marginTop = '10px';
    museKv.style.marginBottom = '10px';
    for (const [lbl, val] of [
      ['Execution Mode', museExecMode === 'native_ide_relay' ? 'Native IDE Relay' : 'Direct + Progress'],
      ['Transport', museTransport],
      ['IDE Tools Synced', String(museBr.active_ide_tools_count ?? 0)],
      ['MCP Calls', String(museBr.total_calls ?? 0)],
    ]) {
      const kv = element('div', 'agy-omni-kv');
      kv.append(element('div', 'agy-omni-kv-label', lbl), element('div', 'agy-omni-kv-val', val));
      museKv.append(kv);
    }
    museCard.append(museKv);

    const museGrid = element('div', 'agy-grid');
    const museModeSel = selectField(
      museGrid,
      'Execution Mode',
      'agy-omni-muse-mode',
      [
        ['native_ide_relay', 'Native IDE Relay (Recommended — zero direct disk access)'],
        ['direct_progress', 'Direct Bridge + Live Progress (allowlist)'],
      ],
      museExecMode,
    );
    const cfAvail = museBr.tunnel?.cloudflared_available ? 'ready' : 'not found';
    const ngAvail = museBr.tunnel?.ngrok_available ? 'ready' : 'not found';
    const tsAvail = museBr.tunnel?.tailscale_available ? 'ready' : 'not found';
    const museTransportSel = selectField(
      museGrid,
      'Tunnel Transport',
      'agy-omni-muse-transport',
      [
        ['cloudflare', `Cloudflare Quick Tunnel (1-click free · ${cfAvail})`],
        ['custom_url', 'Custom Public URL (ngrok static / Tailscale / Domain)'],
        ['edge_wss', 'Edge Relay WSS (Permanent URL, zero tunnel binary)'],
        ['ngrok', `ngrok CLI (${ngAvail})`],
        ['tailscale', `Tailscale Funnel (${tsAvail})`],
      ],
      museTransport,
    );

    const customUrlInput = field(
      museGrid,
      'Custom Public MCP URL',
      'agy-omni-muse-custom-url',
      String(museBr.custom_public_url || ''),
      'https://your-host.ngrok-free.app/muse-mcp',
    );
    const edgeWssInput = field(
      museGrid,
      'Edge Relay WSS URL',
      'agy-omni-muse-edge-wss',
      String(museBr.edge_relay_url || ''),
      'wss://your-relay.workers.dev/ws/bridge',
    );
    const edgePubInput = field(
      museGrid,
      'Edge Public MCP URL',
      'agy-omni-muse-edge-pub',
      String(museBr.edge_public_url || ''),
      'https://your-relay.workers.dev/u/me/muse-mcp',
    );
    museCard.append(museGrid);

    const batchToggle = element('label', 'agy-omni-toggle');
    batchToggle.style.marginTop = '8px';
    const batchChk = element('input');
    batchChk.type = 'checkbox';
    batchChk.id = 'agy-omni-muse-batch';
    batchChk.checked = museBr.batch_tool_enabled !== false;
    const batchDesc = element('div');
    batchDesc.append(
      element('strong', '', 'Enable agy_batch Compound Super-Tool'),
      element(
        'div',
        'agy-muted',
        'Bundles multiple read/search/edit tool calls into 1 MCP round-trip to cut Muse latency up to 10x.',
      ),
    );
    batchToggle.append(batchChk, batchDesc);
    museCard.append(batchToggle);

    const directAllowWrap = element('div');
    directAllowWrap.style.marginTop = '8px';
    directAllowWrap.style.display = 'flex';
    directAllowWrap.style.flexDirection = 'column';
    directAllowWrap.style.gap = '6px';

    const makeAllowRow = (id: string, title: string, desc: string, checked: boolean) => {
      const lbl = element('label', 'agy-omni-toggle');
      const chk = element('input');
      chk.type = 'checkbox';
      chk.id = id;
      chk.checked = checked;
      const d = element('div');
      d.append(element('strong', '', title), element('div', 'agy-muted', desc));
      lbl.append(chk, d);
      directAllowWrap.append(lbl);
      return chk;
    };
    const proxyAllowChk = makeAllowRow(
      'agy-omni-muse-allow-proxy',
      'Direct Allowlist: MCP Proxy (EffectCraft / Local MCP Hub)',
      'Allows Muse to call connected local MCP servers via OmniSwarm.',
      museBr.allow_direct_proxy !== false,
    );
    const writeAllowChk = makeAllowRow(
      'agy-omni-muse-allow-write',
      'Direct Allowlist: Workspace File Write / Edit',
      'Off by default (read-only). Enable only if you want Muse to write files directly without IDE diff approval.',
      Boolean(museBr.allow_direct_write),
    );
    const shellAllowChk = makeAllowRow(
      'agy-omni-muse-allow-shell',
      'Direct Allowlist: Terminal Shell Commands',
      'Off by default. Grants Muse direct shell command execution via OmniSwarm.',
      Boolean(museBr.allow_direct_shell),
    );
    museCard.append(directAllowWrap);

    const syncMuseFieldVisibility = () => {
      const tr = museTransportSel.value;
      const md = museModeSel.value;
      const setFieldHidden = (inp: HTMLInputElement, hidden: boolean) => {
        const wrap = inp.closest('.agy-field') as HTMLElement | null;
        if (wrap) wrap.hidden = hidden;
        else inp.hidden = hidden;
      };
      setFieldHidden(customUrlInput, tr !== 'custom_url');
      setFieldHidden(edgeWssInput, tr !== 'edge_wss');
      setFieldHidden(edgePubInput, tr !== 'edge_wss');
      directAllowWrap.hidden = md !== 'direct_progress';
    };
    museTransportSel.addEventListener('change', syncMuseFieldVisibility);
    museModeSel.addEventListener('change', syncMuseFieldVisibility);
    syncMuseFieldVisibility();

    const collectMuseConfig = () => ({
      execution_mode: museModeSel.value,
      transport: museTransportSel.value,
      custom_public_url: customUrlInput.value.trim(),
      edge_relay_url: edgeWssInput.value.trim(),
      edge_public_url: edgePubInput.value.trim(),
      batch_tool_enabled: batchChk.checked,
      allow_direct_proxy: proxyAllowChk.checked,
      allow_direct_write: writeAllowChk.checked,
      allow_direct_shell: shellAllowChk.checked,
    });

    const museActions = element('div', 'agy-actions');
    museActions.style.marginTop = '10px';
    museActions.append(
      button(
        museEnabled ? 'Disable Muse Bridge (Kill Switch)' : 'Enable Muse Bridge',
        async () => {
          if (museEnabled) {
            setStatus(status, 'Disabling Muse MCP Bridge…');
            const out = unwrapOmniPayload<Record<string, unknown>>(await omniAPI.disableMuseBridge());
            if (out.ok === false || out.error) {
              throw new Error(String(out.error || 'Failed to disable Muse MCP Bridge.'));
            }
            setStatus(status, 'Muse MCP Bridge disabled.');
          } else {
            setStatus(status, 'Starting Muse MCP Bridge & tunnel…');
            const out = unwrapOmniPayload<Record<string, unknown>>(
              await omniAPI.enableMuseBridge(collectMuseConfig()),
            );
            if (out.ok === false || out.error) {
              throw new Error(String(out.error || 'Failed to enable Muse MCP Bridge.'));
            }
            setStatus(status, 'Muse MCP Bridge enabled and listening.');
          }
          await reload();
        },
        status,
        !museEnabled,
      ),
      button(
        'Save Bridge Config',
        async () => {
          setStatus(status, 'Saving Muse Bridge configuration…');
          const out = unwrapOmniPayload<Record<string, unknown>>(
            await omniAPI.saveMuseBridgeConfig(collectMuseConfig()),
          );
          if (out.ok === false || out.error) {
            throw new Error(String(out.error || 'Failed to save Muse Bridge config.'));
          }
          setStatus(status, 'Muse Bridge configuration saved.');
          await reload();
        },
        status,
      ),
      button(
        'Refresh',
        async () => {
          await reload();
        },
        status,
      ),
    );
    museCard.append(museActions);

    if (museEnabled && museBr.mcp_url) {
      const pairBox = element('div', 'agy-group');
      pairBox.style.marginTop = '10px';
      const urlRow = element('div', 'agy-row');
      const urlInfo = element('div', 'agy-row-info');
      urlInfo.append(
        element('strong', '', 'Muse MCP Endpoint URL'),
        element('div', 'agy-muted', String(museBr.mcp_url)),
      );
      urlRow.append(
        urlInfo,
        button(
          'Copy URL',
          async () => {
            await omniAPI.copyMuseBridgeText(String(museBr.mcp_url || ''));
            setStatus(status, 'Copied Muse MCP Endpoint URL.');
          },
          status,
        ),
      );
      pairBox.append(urlRow);

      const enabledMuseAccounts = Array.isArray(museBr.muse_accounts)
        ? museBr.muse_accounts.filter((a) => a.enabled !== false)
        : [];
      const accSummary = element('div', 'agy-muted');
      accSummary.id = 'agy-omni-muse-accounts-summary';
      accSummary.style.marginTop = '8px';
      museAccountsSummaryRef = accSummary;
      pairBox.append(accSummary);

      if (enabledMuseAccounts.length > 1) {
        const accPicker = selectField(
          pairBox,
          'Target Muse Account (Account Pool)',
          'agy-omni-muse-account-target',
          enabledMuseAccounts.map((a) => [
            a.id,
            `${a.label && a.label.trim() ? a.label.trim() : a.id} (${a.paired ? 'Paired ✓' : 'Not Paired'})`,
          ]),
          enabledMuseAccounts[0].id,
        );
        museAccountSelectRef = accPicker;
      }
      syncMuseAccountSelector(museBr.muse_accounts);

      const pairBtns = element('div', 'agy-actions');
      pairBtns.style.marginTop = '8px';
      const autoPairBtn = button(
        pairingInProgress
          ? 'Pairing in Progress…'
          : pairingStatus === 'paired'
            ? 'Re-Pair to Muse (1-Click)'
            : 'Auto-Pair to Muse (1-Click)',
        async () => {
          const targetId = museAccountSelectRef?.value || '';
          setStatus(status, 'Starting 1-click Auto-Pair to Muse…');
          const out = unwrapOmniPayload<OmniMuseBridgeStatus & Record<string, unknown>>(
            await omniAPI.autoPairMuseBridge(targetId ? { account_id: targetId } : {}),
          );
          if (out.ok === false || out.error) {
            throw new Error(String(out.error || 'Auto-Pair failed. You can still pair manually using Copy Pairing Prompt.'));
          }
          setStatus(
            status,
            out.already_running
              ? 'Auto-Pair is already running — tracking live progress…'
              : 'Auto-Pair started — tracking live progress…',
          );
          applyMuseLiveSnapshot(out);
          startMusePairPoll();
        },
        status,
        !pairingInProgress && pairingStatus !== 'paired',
      );
      autoPairBtn.disabled = pairingInProgress;
      autoPairBtnRef = autoPairBtn;
      pairBtns.append(autoPairBtn);

      if (enabledMuseAccounts.length > 1) {
        const pairAllBtn = button(
          pairingInProgress ? 'Pairing All…' : 'Pair All Muse Accounts',
          async () => {
            setStatus(status, `Starting Auto-Pair for all ${enabledMuseAccounts.length} Muse accounts…`);
            const out = unwrapOmniPayload<OmniMuseBridgeStatus & Record<string, unknown>>(
              await omniAPI.autoPairMuseBridge({ pair_all: true }),
            );
            if (out.ok === false || out.error) {
              throw new Error(String(out.error || 'Pair All Muse Accounts failed.'));
            }
            setStatus(
              status,
              out.already_running
                ? 'Auto-Pair is already running — tracking live progress…'
                : `Pairing all ${enabledMuseAccounts.length} Muse accounts sequentially…`,
            );
            applyMuseLiveSnapshot(out);
            startMusePairPoll();
          },
          status,
        );
        pairAllBtn.disabled = pairingInProgress;
        pairAllBtnRef = pairAllBtn;
        pairBtns.append(pairAllBtn);
      }
      if (museBr.pairing_prompt) {
        pairBtns.append(
          button(
            'Copy Pairing Prompt',
            async () => {
              await omniAPI.copyMuseBridgeText(String(museBr.pairing_prompt || ''));
              setStatus(status, 'Copied Muse pairing prompt. Paste in Muse chat, then paste Bearer token in Secure Vault.');
            },
            status,
          ),
        );
      }
      pairBtns.append(
        button(
          'Copy Bearer Token (for Secure Vault)',
          async () => {
            const out = unwrapOmniPayload<Record<string, unknown>>(await omniAPI.copySecurityToken('mcp'));
            if (out.ok === false || out.error) throw new Error(String(out.error || 'Failed to copy MCP token.'));
            setStatus(status, 'Copied MCP Bearer token to clipboard for Muse Secure Vault.');
          },
          status,
        ),
      );
      pairBox.append(pairBtns);
      pairBox.append(
        element(
          'div',
          'agy-muted',
          'Setup in Muse: 1) Paste Pairing Prompt in Muse chat -> 2) Click Connect -> Continue -> paste Bearer Token in Secure Vault -> Add -> 3) Approve domain in Approvals.',
        ),
      );
      museCard.append(pairBox);
    }

    museCard.append(logWrap);
    const initialPairState = applyMuseLiveSnapshot(museBr);
    frag.append(museCard);

    // Zero-flicker in-place polling while Auto-Pair is active (never resets scroll or rebuilds tab)
    if (initialPairState.pBusy || (initialPairState.enabled && initialPairState.pStatus === 'awaiting_handshake')) {
      startMusePairPoll();
    }

    // Load Safeguard & Normal-Usage Alert Card
    const loadSnap = sec.loadSafeguard || {};
    const loadCfg: OmniLoadSafeguardConfig = loadSnap.settings || {
      enabled: true,
      profile: 'normal',
      unlocked: true,
      maxConcurrent: 2,
      minIntervalMs: 1500,
      alertPerMinute: 10,
      alertPerHour: 80,
      blockOnAlert: false,
    };
    let isUnlocked = loadCfg.unlocked !== false;
    const loadLevel = loadSnap.level || 'ok';
    const loadAlerts = Array.isArray(loadSnap.alerts) ? loadSnap.alerts : [];

    const loadCard = element('div', 'agy-omni-card');
    loadCard.id = 'agy-omni-load-safeguard-card';
    const loadHead = element('div', 'agy-toolbar');
    const loadBadgesWrap = element('div');
    loadBadgesWrap.style.display = 'flex';
    loadBadgesWrap.style.gap = '6px';
    loadBadgesWrap.style.alignItems = 'center';
    const lockBadge = element('span', 'agy-omni-load-badge', isUnlocked ? 'Unlocked' : 'Safe Lock');
    lockBadge.id = 'agy-omni-load-lock-badge';
    lockBadge.dataset.level = isUnlocked ? 'warn' : 'ok';
    const loadBadge = element(
      'span',
      'agy-omni-load-badge',
      loadLevel === 'critical' ? 'Overload Alert' : loadLevel === 'warn' ? 'Elevated Load' : 'Normal Load',
    );
    loadBadge.dataset.level = loadLevel;
    loadBadgesWrap.append(lockBadge, loadBadge);
    loadHead.append(element('h3', '', 'Load Safeguard & Normal-Usage Alert'), loadBadgesWrap);
    loadCard.append(loadHead);

    if (loadLevel !== 'ok' && loadAlerts.length) {
      const alertBox = element('div', 'agy-omni-alert-banner');
      alertBox.setAttribute('role', 'alert');
      alertBox.dataset.level = loadLevel;
      alertBox.append(
        element('strong', '', loadLevel === 'critical' ? 'Normal Load Exceeded' : 'Approaching Normal Load Limit'),
      );
      for (const msg of loadAlerts) {
        alertBox.append(element('div', '', msg));
      }
      loadCard.append(alertBox);
    }

    const loadKv = element('div', 'agy-omni-kv-grid');
    loadKv.style.marginTop = '8px';
    loadKv.style.marginBottom = '12px';
    for (const [lbl, val] of [
      ['In-Flight / Cap', `${loadSnap.inFlight ?? 0} / ${loadCfg.maxConcurrent}`],
      ['Last 1 Min', `${loadSnap.lastMinuteCount ?? 0} / ${loadCfg.alertPerMinute}`],
      ['Last 1 Hour', `${loadSnap.lastHourCount ?? 0} / ${loadCfg.alertPerHour}`],
      ['Throttled / Paused', `${loadSnap.throttledCount ?? 0} / ${loadSnap.blockedCount ?? 0}`],
    ]) {
      const kv = element('div', 'agy-omni-kv');
      kv.append(element('div', 'agy-omni-kv-label', lbl), element('div', 'agy-omni-kv-val', val));
      loadKv.append(kv);
    }
    loadCard.append(loadKv);

    const guardToggleLabel = element('label', 'agy-omni-toggle');
    const guardEnabledChk = element('input');
    guardEnabledChk.type = 'checkbox';
    guardEnabledChk.id = 'agy-omni-load-enabled';
    guardEnabledChk.checked = isUnlocked ? loadCfg.enabled !== false : true;
    const guardEnabledDesc = element('div');
    guardEnabledDesc.append(
      element('strong', '', 'Enable Load Safeguard & Pacing'),
      element(
        'div',
        'agy-muted',
        'Caps concurrent requests, paces rapid turns, and alerts when session load exceeds normal personal thresholds. Unlock Safeguard to disable or customize beyond safe bounds.',
      ),
    );
    guardToggleLabel.append(guardEnabledChk, guardEnabledDesc);
    loadCard.append(guardToggleLabel);

    const loadGrid = element('div', 'agy-grid');
    const profileSelect = selectField(
      loadGrid,
      'Safeguard Profile',
      'agy-omni-load-profile',
      [
        ['conservative', 'Conservative (1x, 4s pacing, 5/m · 35/h)'],
        ['normal', 'Normal (2x, 1.5s pacing, 10/m · 80/h)'],
        ['custom', 'Custom Thresholds (Unlock required)'],
      ],
      loadCfg.profile || 'normal',
    );
    const maxConcInput = field(
      loadGrid,
      'Max Concurrency',
      'agy-omni-load-max-concurrent',
      String(loadCfg.maxConcurrent),
    );
    maxConcInput.type = 'number';
    maxConcInput.min = '1';
    const minIntInput = field(loadGrid, 'Min Interval (ms)', 'agy-omni-load-min-interval', String(loadCfg.minIntervalMs));
    minIntInput.type = 'number';
    minIntInput.step = '250';
    const alertMinInput = field(
      loadGrid,
      'Alert Threshold (/ min)',
      'agy-omni-load-alert-min',
      String(loadCfg.alertPerMinute),
    );
    alertMinInput.type = 'number';
    alertMinInput.min = '1';
    const alertHrInput = field(
      loadGrid,
      'Alert Threshold (/ hour)',
      'agy-omni-load-alert-hour',
      String(loadCfg.alertPerHour),
    );
    alertHrInput.type = 'number';
    alertHrInput.min = '5';
    loadCard.append(loadGrid);

    const syncLockUi = () => {
      guardEnabledChk.disabled = !isUnlocked;
      if (!isUnlocked) guardEnabledChk.checked = true;
      const customOpt = profileSelect.querySelector<HTMLOptionElement>('option[value="custom"]');
      if (customOpt) customOpt.disabled = !isUnlocked;
      if (!isUnlocked && profileSelect.value === 'custom') {
        profileSelect.value = 'normal';
        maxConcInput.value = '2';
        minIntInput.value = '1500';
        alertMinInput.value = '10';
        alertHrInput.value = '80';
      }
      maxConcInput.disabled = !isUnlocked;
      maxConcInput.max = isUnlocked ? '8' : '2';
      minIntInput.disabled = !isUnlocked;
      minIntInput.min = isUnlocked ? '0' : '1000';
      minIntInput.max = '60000';
      alertMinInput.disabled = !isUnlocked;
      alertMinInput.max = isUnlocked ? '120' : '15';
      alertHrInput.disabled = !isUnlocked;
      alertHrInput.max = isUnlocked ? '1000' : '120';
      lockBadge.textContent = isUnlocked ? 'Unlocked' : 'Safe Lock';
      lockBadge.dataset.level = isUnlocked ? 'warn' : 'ok';
    };

    profileSelect.addEventListener('change', () => {
      if (profileSelect.value === 'conservative') {
        maxConcInput.value = '1';
        minIntInput.value = '4000';
        alertMinInput.value = '5';
        alertHrInput.value = '35';
      } else if (profileSelect.value === 'normal') {
        maxConcInput.value = '2';
        minIntInput.value = '1500';
        alertMinInput.value = '10';
        alertHrInput.value = '80';
      }
    });

    const blockToggleLabel = element('label', 'agy-omni-toggle');
    blockToggleLabel.style.marginTop = '10px';
    const blockChk = element('input');
    blockChk.type = 'checkbox';
    blockChk.id = 'agy-omni-load-block';
    blockChk.checked = Boolean(loadCfg.blockOnAlert);
    const blockDesc = element('div');
    blockDesc.append(
      element('strong', '', 'Pause Requests When Threshold Exceeded'),
      element(
        'div',
        'agy-muted',
        'When enabled, returns a local 429 safeguard pause once 1-min or 1-hr alert thresholds are crossed (off = warn & throttle only).',
      ),
    );
    blockToggleLabel.append(blockChk, blockDesc);
    loadCard.append(blockToggleLabel);

    // Inline confirmation box before unlocking high-load / disable controls
    const unlockConfirmBox = element('div', 'agy-omni-alert-banner');
    unlockConfirmBox.id = 'agy-omni-load-unlock-confirm';
    unlockConfirmBox.dataset.level = 'warn';
    unlockConfirmBox.hidden = true;
    unlockConfirmBox.style.marginTop = '10px';
    unlockConfirmBox.append(
      element('strong', '', 'Confirm Unlock Safeguard Limits'),
      element(
        'div',
        '',
        'Unlocking allows disabling pacing or setting higher concurrency/burst limits (up to 8x concurrency, 0 ms interval). Higher load increases rate-limit and account cooldown risk. Continue?',
      ),
    );
    const unlockConfirmBtns = element('div', 'agy-actions');
    unlockConfirmBtns.style.marginTop = '8px';
    const confirmUnlockBtn = button(
      'Confirm Unlock',
      async () => {
        isUnlocked = true;
        unlockConfirmBox.hidden = true;
        syncLockUi();
        const saved = unwrapOmniPayload<Record<string, unknown>>(
          await omniAPI.saveRouting({
            omniLoadSafeguard: {
              enabled: guardEnabledChk.checked,
              profile: (profileSelect.value || 'normal') as OmniLoadSafeguardConfig['profile'],
              unlocked: true,
              maxConcurrent: Number(maxConcInput.value) || 2,
              minIntervalMs: Math.max(0, Number(minIntInput.value) || 0),
              alertPerMinute: Number(alertMinInput.value) || 10,
              alertPerHour: Number(alertHrInput.value) || 80,
              blockOnAlert: blockChk.checked,
            },
          }),
        );
        if (saved.ok === false || saved.error) {
          throw new Error(String(saved.error || 'Failed to unlock safeguard.'));
        }
        setStatus(status, 'Load safeguard unlocked — custom thresholds & disable toggle are now editable.');
        await reload();
      },
      status,
      true,
    );
    confirmUnlockBtn.id = 'agy-omni-load-confirm-unlock';
    const cancelUnlockBtn = button('Cancel', () => {
      unlockConfirmBox.hidden = true;
    });
    unlockConfirmBtns.append(confirmUnlockBtn, cancelUnlockBtn);
    unlockConfirmBox.append(unlockConfirmBtns);
    loadCard.append(unlockConfirmBox);

    const loadActions = element('div', 'agy-actions');
    const lockToggleBtn = button(
      isUnlocked ? 'Re-lock Safeguard' : 'Unlock Safeguard',
      async () => {
        if (!isUnlocked) {
          unlockConfirmBox.hidden = false;
          return;
        }
        const safeProfile: 'conservative' | 'normal' =
          profileSelect.value === 'conservative' ? 'conservative' : 'normal';
        const preset =
          safeProfile === 'conservative'
            ? { maxConcurrent: 1, minIntervalMs: 4000, alertPerMinute: 5, alertPerHour: 35 }
            : { maxConcurrent: 2, minIntervalMs: 1500, alertPerMinute: 10, alertPerHour: 80 };
        const saved = unwrapOmniPayload<Record<string, unknown>>(
          await omniAPI.saveRouting({
            omniLoadSafeguard: {
              enabled: true,
              profile: safeProfile,
              unlocked: false,
              ...preset,
              blockOnAlert: blockChk.checked,
            },
          }),
        );
        if (saved.ok === false || saved.error) {
          throw new Error(String(saved.error || 'Failed to re-lock safeguard.'));
        }
        setStatus(status, 'Load safeguard re-locked to safe bounds.');
        await reload();
      },
      status,
    );
    lockToggleBtn.id = 'agy-omni-load-unlock-btn';
    loadActions.append(
      button(
        'Save Safeguard',
        async () => {
          const payload = {
            omniLoadSafeguard: {
              enabled: isUnlocked ? guardEnabledChk.checked : true,
              profile: (!isUnlocked && profileSelect.value === 'custom'
                ? 'normal'
                : profileSelect.value || 'normal') as OmniLoadSafeguardConfig['profile'],
              unlocked: isUnlocked,
              maxConcurrent: Number(maxConcInput.value) || 2,
              minIntervalMs: Math.max(0, Number(minIntInput.value) || 0),
              alertPerMinute: Number(alertMinInput.value) || 10,
              alertPerHour: Number(alertHrInput.value) || 80,
              blockOnAlert: blockChk.checked,
            },
          };
          const saved = unwrapOmniPayload<Record<string, unknown>>(await omniAPI.saveRouting(payload));
          if (saved.ok === false || saved.error) {
            throw new Error(String(saved.error || 'Failed to save load safeguard settings.'));
          }
          setStatus(status, 'Load safeguard settings saved.');
          await reload();
        },
        status,
        true,
      ),
      lockToggleBtn,
      button(
        'Reset Counters',
        async () => {
          await omniAPI.resetLoadStats();
          setStatus(status, 'Session load counters reset.');
          await reload();
        },
        status,
      ),
    );
    loadCard.append(loadActions);
    syncLockUi();
    frag.append(loadCard);

    // Offline Mode (Local-Only) Card
    const offlineCard = element('div', 'agy-omni-card');
    offlineCard.id = 'agy-omni-offline-mode-card';
    const offlineHead = element('div', 'agy-toolbar');
    const isOffline = Boolean(sec.offlineMode);
    const offlineBadge = element('span', 'agy-omni-load-badge', isOffline ? 'Offline (Local Only)' : 'Online');
    offlineBadge.dataset.level = isOffline ? 'ok' : 'warn';
    offlineHead.append(element('h3', '', 'Offline Mode (Local-Only Runtime)'), offlineBadge);
    offlineCard.append(offlineHead);

    const offlineToggleLabel = element('label', 'agy-omni-toggle');
    offlineToggleLabel.style.marginTop = '8px';
    const offlineChk = element('input');
    offlineChk.type = 'checkbox';
    offlineChk.id = 'agy-omni-offline-mode-chk';
    offlineChk.checked = isOffline;
    const offlineDesc = element('div');
    offlineDesc.append(
      element('strong', '', 'Strict Local Loopback Only (Block All Cloud Traffic)'),
      element(
        'div',
        'agy-muted',
        'Serves local models (Ollama, LM Studio, llama.cpp on 127.0.0.1 / localhost) instantly with 0 outbound requests to Google Cloud Code or remote APIs.',
      ),
    );
    offlineToggleLabel.append(offlineChk, offlineDesc);
    offlineCard.append(offlineToggleLabel);

    const freezeUpdateLabel = element('label', 'agy-omni-toggle');
    freezeUpdateLabel.style.marginTop = '8px';
    const freezeUpdateChk = element('input');
    freezeUpdateChk.type = 'checkbox';
    freezeUpdateChk.id = 'agy-omni-block-autoupdate-chk';
    freezeUpdateChk.checked = sec.blockAutoUpdate !== false;
    const freezeUpdateDesc = element('div');
    freezeUpdateDesc.append(
      element('strong', '', 'Freeze Silent AGY Auto-Updates (Patch Protection)'),
      element(
        'div',
        'agy-muted',
        'Prevents electron-updater from silently overwriting app.asar on quit so your OmniSwarm patch survives Antigravity updates (applies on next launch).',
      ),
    );
    freezeUpdateLabel.append(freezeUpdateChk, freezeUpdateDesc);
    offlineCard.append(freezeUpdateLabel);

    const offlineActions = element('div', 'agy-actions');
    offlineActions.append(
      button(
        'Save Runtime Guard',
        async () => {
          const saved = unwrapOmniPayload<Record<string, unknown>>(
            await omniAPI.saveRouting({
              offlineMode: offlineChk.checked,
              blockAutoUpdate: freezeUpdateChk.checked,
            }),
          );
          if (saved.ok === false || saved.error) {
            throw new Error(String(saved.error || 'Failed to save runtime guard settings.'));
          }
          setStatus(
            status,
            `${offlineChk.checked ? 'Offline Mode ON' : 'Offline Mode OFF'} · ${freezeUpdateChk.checked ? 'Auto-Update Freeze ON' : 'Auto-Update Freeze OFF'}.`,
          );
          await reload();
        },
        status,
        true,
      ),
    );
    offlineCard.append(offlineActions);
    frag.append(offlineCard);

    // Google ToS Risk & Mitigation Notice
    const notice = element('div', 'agy-omni-notice');
    notice.append(
      element('strong', '', 'Google ToS Risk & Mitigation Notice'),
      element(
        'div',
        '',
        'Web2API cookie sessions interact with Google Gemini web endpoints rather than an official Google API and may violate Google Terms of Service, trigger rate limits, or cause temporary account cooldowns or restrictions. Mitigations active here: strict 127.0.0.1 loopback binding, client-side Load Safeguard pacing & overload alerts, per-account concurrency caps, automatic cooldown backoff, and BYOK official/local provider fallback under Custom Providers.',
      ),
    );
    frag.append(notice);
    body.replaceChildren(frag);
  }

  async function refreshOmniGlobalLoadAlert(): Promise<void> {
    const banner = document.getElementById('agy-omni-global-load-alert');
    if (!banner || !banner.isConnected) return;
    const raw = await omniAPI.getLoadStatus().catch(() => null);
    if (!banner.isConnected || !raw) {
      banner.hidden = true;
      return;
    }
    const snap = unwrapOmniPayload<OmniLoadStatusSnapshot & Record<string, unknown>>(raw);
    const level = snap.level || 'ok';
    const alerts = Array.isArray(snap.alerts) ? snap.alerts : [];
    if (level === 'ok' || !alerts.length) {
      banner.hidden = true;
      banner.replaceChildren();
      return;
    }
    banner.hidden = false;
    banner.dataset.level = level;
    banner.replaceChildren(
      element(
        'strong',
        '',
        level === 'critical' ? 'Load Safeguard Alert — Normal Threshold Exceeded' : 'Load Safeguard Warning — Elevated Usage',
      ),
      element('div', '', alerts[0] || ''),
    );
  }

  async function renderOmniActiveSubTab(): Promise<void> {
    if (typeof document === 'undefined' || !document) return;
    const body = document.getElementById('agy-omni-tab-body');
    const status = document.getElementById('agy-omni-system-status');
    if (!body || !status || !body.isConnected) return;
    const version = ++omniTabRenderVersion;
    setStatus(status, '');
    void refreshOmniGlobalLoadAlert().catch(() => {});
    try {
      if (activeOmniTab === 'overview') await renderOmniOverviewTab(body, status, version);
      else if (activeOmniTab === 'accounts') await renderOmniAccountsTab(body, status, version);
      else if (activeOmniTab === 'providers') await renderOmniProvidersTab(body, status, version);
      else if (activeOmniTab === 'routing') await renderOmniRoutingTab(body, status, version);
      else await renderOmniSecurityTab(body, status, version);
    } catch {
      // Ignore DOM teardown errors when settings modal or jsdom closes mid-render.
    }
  }

  function createOmniSystemPanel(isFallback: boolean): HTMLElement {
    const panel = element('section', isFallback ? 'agy-omni-panel-fallback' : '');
    panel.id = 'agy-omni-system-panel';
    panel.setAttribute('aria-label', 'Omni System');
    panel.hidden = !isFallback && !omniPanelActive;

    const header = element('div', 'agy-toolbar');
    const titleWrap = element('div');
    titleWrap.style.display = 'flex';
    titleWrap.style.alignItems = 'center';
    titleWrap.append(createOmniSwarmLogo(20), element('h2', '', 'Omni System'));
    header.append(titleWrap, element('span', 'agy-muted', 'Native OmniSwarm Engine & Gateway Control'));

    const tablist = element('div', 'agy-omni-subtabs');
    tablist.setAttribute('role', 'tablist');
    tablist.setAttribute('aria-label', 'Omni System sections');

    const status = statusNode();
    status.id = 'agy-omni-system-status';
    const globalLoadAlert = element('div', 'agy-omni-alert-banner');
    globalLoadAlert.id = 'agy-omni-global-load-alert';
    globalLoadAlert.setAttribute('role', 'alert');
    globalLoadAlert.hidden = true;
    const tabBody = element('div', 'agy-omni-tab-panel');
    tabBody.id = 'agy-omni-tab-body';
    tabBody.setAttribute('role', 'tabpanel');

    const syncTabButtons = () => {
      for (const btn of tablist.querySelectorAll<HTMLButtonElement>('[data-omni-tab]')) {
        btn.setAttribute('aria-selected', String(btn.dataset.omniTab === activeOmniTab));
      }
    };
    for (const tab of OMNI_SUBTABS) {
      const tabBtn = element('button', 'agy-omni-subtab', tab.label);
      tabBtn.type = 'button';
      tabBtn.setAttribute('role', 'tab');
      tabBtn.dataset.omniTab = tab.id;
      tabBtn.setAttribute('aria-selected', String(tab.id === activeOmniTab));
      tabBtn.addEventListener('click', () => {
        activeOmniTab = tab.id;
        syncTabButtons();
        void renderOmniActiveSubTab().catch(() => {});
      });
      tablist.append(tabBtn);
    }
    panel.append(header, tablist, globalLoadAlert, status, tabBody);
    return panel;
  }

  function injectOmniSystemNavigation(): void {
    try {
      if (!document.body) return;
      const root = findSettingsRoot();
      if (!root) {
        omniPanelActive = false;
        restoreOmniHiddenSiblings();
        document.getElementById('agy-omni-nav-section')?.remove();
        document.getElementById('agy-omni-nav-item')?.remove();
        document.getElementById('agy-omni-system-panel')?.remove();
        return;
      }
      installStyles();
      const sidebar = findSettingsSidebar(root);
      if (sidebar) {
        const contentPane = findSettingsContentPane(root, sidebar);
        let panel = document.getElementById('agy-omni-system-panel');
        if (!panel || panel.parentElement !== contentPane) {
          panel?.remove();
          panel = createOmniSystemPanel(false);
          contentPane.append(panel);
        } else {
          panel.classList.remove('agy-omni-panel-fallback');
        }
        if (!omniPanelActive) {
          panel.hidden = true;
        } else {
          for (const child of Array.from(contentPane.children)) {
            if (!(child instanceof HTMLElement) || child === panel) continue;
            if (!omniHiddenSiblings.has(child)) omniHiddenSiblings.set(child, Boolean(child.hidden));
            child.hidden = true;
            child.dataset.agyOmniHidden = '1';
          }
          panel.hidden = false;
          ensureOmniScrollHost(contentPane);
        }
        const isNativeSidebar = sidebar.matches('[data-testid="settings-sidebar"]');
        let navItem = document.getElementById('agy-omni-nav-item') as HTMLButtonElement | null;
        if (!navItem || !sidebar.contains(navItem)) {
          document.getElementById('agy-omni-nav-section')?.remove();
          navItem?.remove();
          navItem = element('button', 'agy-omni-nav-item');
          navItem.id = 'agy-omni-nav-item';
          navItem.type = 'button';
          navItem.setAttribute('data-testid', 'settings-nav-item-Omni System');
          navItem.dataset.active = omniPanelActive ? 'true' : 'false';
          navItem.append(createOmniSwarmLogo(16), element('span', 'agy-omni-nav-label', 'Omni System'));
          navItem.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const latestPanel = document.getElementById('agy-omni-system-panel');
            if (latestPanel) setOmniPanelVisible(true, contentPane, latestPanel, sidebar);
          });
          if (isNativeSidebar) {
            const scrollList = sidebar.querySelector<HTMLElement>('.overflow-y-auto') || sidebar;
            const section = element('div');
            section.id = 'agy-omni-nav-section';
            const head = element('div', 'agy-omni-nav-section-head');
            head.append(element('h2', 'agy-omni-nav-section-title', 'Omni'));
            const wrap = element('div', 'agy-omni-nav-wrap');
            wrap.append(navItem);
            section.append(head, wrap);
            const spacer = Array.from(scrollList.children).find(
              (child): child is HTMLElement =>
                child instanceof HTMLElement && child.classList.contains('flex-1') && !child.children.length,
            );
            if (spacer) scrollList.insertBefore(section, spacer);
            else scrollList.append(section);
          } else {
            sidebar.append(navItem);
          }
        }
        if (!sidebar.dataset.agyOmniDelegateHooked) {
          sidebar.dataset.agyOmniDelegateHooked = '1';
          sidebar.addEventListener(
            'click',
            (ev) => {
              const target = ev.target as HTMLElement | null;
              const clickedBtn = target?.closest<HTMLElement>('button, [role="tab"], a');
              if (!clickedBtn || clickedBtn.id === 'agy-omni-nav-item') return;
              if (!omniPanelActive) return;
              const latestPanel = document.getElementById('agy-omni-system-panel');
              const latestPane = latestPanel?.parentElement || contentPane;
              if (latestPanel) setOmniPanelVisible(false, latestPane, latestPanel, sidebar);
            },
            true,
          );
        }
        syncAgyTheme();
        return;
      }
      // Graceful fallback inside Settings content when sidebar nav is not found
      const fallbackMount = findSettingsMount() || root;
      const existing = document.getElementById('agy-omni-system-panel');
      if (existing && existing.parentElement === fallbackMount) return;
      existing?.remove();
      const panel = createOmniSystemPanel(true);
      fallbackMount.append(panel);
      syncAgyTheme();
      void renderOmniActiveSubTab().catch(() => {});
    } catch (error) {
      console.error('[Model Patch] Failed to mount Omni System UI:', error);
    }
  }

  function setupInjectionObserver(): void {
    injectCustomModelsSection();
    injectUsageTabOmniQuota();
    injectOmniSystemNavigation();
    if (!document.body) return;
    checkModelPickerSearch();
    refreshLockedModelMap();
    decorateComposerOmniSwarmLogos();
    syncAgyTheme();
    fleetTimer = setInterval(() => {
      void refreshFleetQuotas();
      void refreshOmniSwarmQuota().catch(() => {});
      refreshLockedModelMap();
    }, 30_000);
    let pending: ReturnType<typeof setTimeout> | undefined;
    const observer = new MutationObserver(() => {
      if (pending) clearTimeout(pending);
      pending = setTimeout(() => {
        pending = undefined;
        syncAgyTheme();
        injectCustomModelsSection();
        injectUsageTabOmniQuota();
        injectOmniSystemNavigation();
        checkModelPickerSearch();
        decorateComposerOmniSwarmLogos();
      }, 150);
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['hidden', 'aria-hidden', 'class', 'style', 'data-state'],
    });
    window.addEventListener(
      'pagehide',
      () => {
        observer.disconnect();
        if (pending) clearTimeout(pending);
        if (fleetTimer) clearInterval(fleetTimer);
      },
      { once: true },
    );
  }

  // --- Network Interceptor for Model Injection --------------------------

  function isSafeToIntercept(url: string): boolean {
    // Never touch the internal Connect-RPC LanguageServerService channel —
    // those responses are protocol-framed, not plain JSON, and rewriting
    // them corrupts the renderer's RPC client / store hydration.
    if (url.includes('exa.language_server_pb.')) return false;
    if (url.includes('/LanguageServerService/')) return false;
    return true;
  }

  function isJsonResponse(contentType: string | null): boolean {
    return contentType?.split(';', 1)[0].trim().toLowerCase() === 'application/json';
  }

  const customModelsCache: { models: any[]; ts: number } = { models: [], ts: 0 };

  function injectMissingCustomModels(parsed: Record<string, unknown>, customModels: any[]): boolean {
    const key =
      ['models', 'availableModels', 'available_models'].find((name) => parsed[name] !== undefined) || 'models';
    const collection = parsed[key];
    // Preserve list/protocol shapes we do not own; the proxy handles array catalogs.
    if (collection !== undefined && (!collection || typeof collection !== 'object' || Array.isArray(collection)))
      return false;
    const modelsObj = (collection || {}) as Record<string, any>;
    const legacySlug = (model: any) =>
      'custom-' +
      String(model.externalModelName || model.name || '')
        .replace(/^models\//, '')
        .replace(/[^a-zA-Z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .toLowerCase();
    const usedLabels = new Set(
      Object.values(modelsObj)
        .map((entry) => entry?.displayName)
        .filter((label) => typeof label === 'string'),
    );
    let changed = false;
    for (const model of customModels) {
      if (model.nativePickerAvailable === false) continue;
      const authoritative = typeof model.nativeCatalogId === 'string' && typeof model.nativeModelId === 'string';
      const slug = authoritative ? model.nativeCatalogId : legacySlug(model);
      // Compatibility with older IPC: never guess a shared external alias for effort variants.
      if (!authoritative && customModels.filter((other) => legacySlug(other) === slug).length !== 1) continue;
      const placeholder = authoritative
        ? model.nativeModelId
        : 'MODEL_PLACEHOLDER_M' +
          (400 + (hashCodeStr(String(model.displayName || model.name || 'custom-model').toLowerCase()) % 200));
      const baseLabel = model.displayName || model.name;
      // The proxy is authoritative. Reinjection must not overwrite its capabilities or add a legacy duplicate.
      if (
        Object.prototype.hasOwnProperty.call(modelsObj, slug) ||
        Object.entries(modelsObj).some(
          ([id, entry]) => id.startsWith('custom-') && entry?.model === placeholder && entry.displayName === baseLabel,
        )
      )
        continue;
      let displayName = baseLabel;
      if (
        usedLabels.has(displayName) ||
        customModels.filter((entry) => (entry.displayName || entry.name) === baseLabel).length > 1
      )
        displayName = `${baseLabel} (${String(model.name).replace(/^models\//, '')})`;
      let suffix = 2;
      while (usedLabels.has(displayName))
        displayName = `${baseLabel} (${String(model.name).replace(/^models\//, '')} #${suffix++})`;
      usedLabels.add(displayName);
      modelsObj[slug] = {
        displayName,
        recommended: true,
        maxTokens: model.nativeContextWindow || model.contextWindow || 1048576,
        maxOutputTokens: model.nativeMaxOutputTokens || model.maxOutputTokens || 4096,
        tokenizerType: 'LLAMA_WITH_SPECIAL',
        model: placeholder,
        apiProvider: 'API_PROVIDER_GOOGLE_GEMINI',
        modelProvider: 'MODEL_PROVIDER_GOOGLE',
        ...(authoritative && model.nativeModelExperiments ? { modelExperiments: model.nativeModelExperiments } : {}),
      };
      changed = true;
    }
    if (changed) parsed[key] = modelsObj;
    return changed;
  }

  async function getCustomModelsForInjection(): Promise<any[]> {
    if (Date.now() - customModelsCache.ts < 30000) return customModelsCache.models;
    try {
      customModelsCache.models = (await storageAPI.getCustomModels()).filter((model) => model.enabled !== false);
      customModelsCache.ts = Date.now();
    } catch {
      /* ignore */
    }
    return customModelsCache.models;
  }

  // Intercept XHR to inject custom models into GetAvailableModels responses
  const origXHROpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (
    method: string,
    url: string | URL,
    async?: boolean,
    username?: string | null,
    password?: string | null,
  ) {
    (this as any)._agy_url = typeof url === 'string' ? url : url.toString();
    (this as any)._agy_method = method;
    (this as any)._agy_async = async !== false;
    return origXHROpen.call(this, method, url, async !== false, username, password);
  };

  const origXHRSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (body?: Document | XMLHttpRequestBodyInit | null) {
    const url: string = (this as any)._agy_url || '';

    if ((url.includes('GetAvailableModels') || url.includes('fetchAvailableModels')) && isSafeToIntercept(url)) {
      // Warm the cache without delaying native XHR events. If it is not ready by
      // DONE, leave the response alone; load/readystatechange ordering must survive.
      if ((this as any)._agy_async) void getCustomModelsForInjection();
      const origOnReady = this.onreadystatechange;
      this.onreadystatechange = (ev: Event) => {
        if (
          this.readyState === 4 &&
          this.status === 200 &&
          (this.responseType === '' || this.responseType === 'text') &&
          isJsonResponse(this.getResponseHeader('content-type'))
        ) {
          const customModels = customModelsCache.models;
          if (customModels && customModels.length > 0) {
            try {
              const responseText = this.responseText;
              if (responseText && responseText.length > 10) {
                const parsed = JSON.parse(responseText) as Record<string, unknown>;
                if (injectMissingCustomModels(parsed, customModels)) {
                  // Override only a changed response; keep native event ordering intact.
                  Object.defineProperty(this, 'responseText', { value: JSON.stringify(parsed), writable: true });
                  Object.defineProperty(this, 'response', { value: JSON.stringify(parsed), writable: true });
                }
              }
            } catch {
              /* ignore parse errors */
            }
          }
        }
        if (origOnReady) origOnReady.call(this, ev);
      };
    }
    return origXHRSend.call(this, body);
  };

  // Intercept fetch responses for model endpoints
  const origFetch = window.fetch;
  window.fetch = async function (input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const response = await origFetch.call(window, input, init);

    if (
      (url.includes('GetAvailableModels') || url.includes('fetchAvailableModels')) &&
      isSafeToIntercept(url) &&
      response.ok
    ) {
      if (!isJsonResponse(response.headers.get('content-type'))) {
        return response;
      }
      const customModels = await getCustomModelsForInjection();
      if (customModels && customModels.length > 0) {
        try {
          const cloned = response.clone();
          const text = await cloned.text();
          if (text && text.length > 10) {
            const parsed = JSON.parse(text) as Record<string, unknown>;
            if (!injectMissingCustomModels(parsed, customModels)) return response;
            return new Response(JSON.stringify(parsed), {
              status: response.status,
              statusText: response.statusText,
              headers: response.headers,
            });
          }
        } catch {
          /* ignore parse errors */
        }
      }
    }
    return response;
  };

  function hashCodeStr(s: string): number {
    let h = 5381;
    for (let i = 0; i < s.length; i++) {
      h = (h << 5) + h + s.charCodeAt(i);
      h = h & h;
    }
    return Math.abs(h);
  }

  // Start the observer
  setupInjectionObserver();
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootCustomPreload, { once: true });
} else {
  bootCustomPreload();
}
