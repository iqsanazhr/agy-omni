<h1 align="center">
  <img src="icon.png" alt="Antigravity Omni" width="104">
  <br>
  Antigravity Omni (<code>agy-omni</code>)
</h1>

<p align="center">
  <a href="https://github.com/iqsanazhr/agy-omni"><img src="https://img.shields.io/badge/TypeScript-Electron_Runtime_Addon-3178C6?logo=typescript&logoColor=white" alt="TypeScript Electron Addon"></a>
  <a href="https://github.com/iqsanazhr/omniswarm"><img src="https://img.shields.io/badge/Engine-Embedded_OmniSwarm_Sidecar-0EA5E9" alt="Embedded OmniSwarm Sidecar"></a>
  <img src="https://img.shields.io/badge/IPC-23_omni:*_Channels-7C3AED" alt="23 omni IPC Channels">
  <img src="https://img.shields.io/badge/Settings_UI-Native_5--Tab_Omni_System-10B981" alt="Native 5-Tab Omni System UI">
  <img src="https://img.shields.io/badge/Routing-Hybrid_Cursor_%2B_Wildcard_Subagents-6366F1" alt="Hybrid Cursor and Wildcard Subagents">
  <img src="https://img.shields.io/badge/Security-Loopback_127.0.0.1_Only-16A34A" alt="Loopback Only Security">
  <img src="https://img.shields.io/badge/Tests-1900_Passing_(77_Suites)-0284C7" alt="1900 Tests Passing">
</p>

<p align="center">
  <b>All-in-One Embedded OmniSwarm Engine, Native 5-Tab <code>OMNI → Omni System</code> Settings UI, 25-Channel Loopback IPC Bridge, Client-Side Load Safeguard &amp; Normal-Usage Alerts, Encrypted Model Auto-Bootstrap, Hybrid Cursor Sessions (<code>x-omni-use-cursor: 1</code>), Wildcard Subagent Routing, &amp; Transactional Patcher — Directly Inside Antigravity Desktop Without Any Separate Intermediary App.</b>
</p>

> [!WARNING]
> **Unofficial Client Modification &amp; Account Risk Notice:** `agy-omni` is an independent open-source project and is **not affiliated with or endorsed by Google**. Patching Antigravity Desktop (`app.asar` / language server) is an **unofficial client modification** outside Antigravity's Terms of Service, and using the embedded OmniSwarm Gemini Web bridge interacts with consumer `gemini.google.com` sessions rather than an official API. For local-only workflows (Ollama / LM Studio), enable **Offline Mode (`offlineMode: true`)** and the built-in **Load Safeguard** (`Settings → OMNI → Omni System → Gateway &amp; Security`). See [ToS Risks &amp; Risk Mitigation](#%EF%B8%8F-google-terms-of-service-tos-risks--risk-mitigation) below.

---

**Antigravity Omni (`agy-omni`)** fuses the **Antigravity Desktop Add-On** proxy/patcher with the Pure Rust **[OmniSwarm](https://github.com/iqsanazhr/omniswarm)** headless gateway engine into **one seamless desktop experience**. Instead of manually launching a separate `OmniSwarm.exe` window and hand-copying tokens into `custom_models.json`, Antigravity Omni runs two tightly integrated planes inside Antigravity Desktop itself:

- **Plane 1 — Managed Embedded OmniSwarm Sidecar &amp; Encrypted Auto-Bootstrap (`omniSidecar.ts`, `omniBootstrap.ts`):** Automatically spawns `omniswarm.exe serve --no-swarm` strictly bound to `127.0.0.1`, reuses an already-healthy local OmniSwarm daemon if present, dynamically selects conflict-free loopback ports, cleanly terminates only the process it owns on shutdown, and idempotently upserts all **9 OmniSwarm models** (`Auto`, `Helium Low/Med/High`, `Neon Low/Med/High`, `Helium Task`, `Neon Task`) encrypted via `cryptoStore` without touching other user models or logging plaintext tokens.
- **Plane 2 — Native `OMNI → Omni System` Settings UI &amp; 23-Channel IPC Bridge (`omniIpc.ts`, `customPreload.ts`, `proxy/`):** Embeds the full OmniSwarm System control plane straight into Antigravity Desktop's native Settings sidebar with **5 native-themed sub-tabs** (Light &amp; Dark mode parity, zero raw iframes, crisp CSS motion guardrails), backed by **23 `omni:*` IPC channels**, live `/v1/quota` monitoring, **Hybrid Cursor** delta routing (`x-omni-use-cursor: 1`), and **wildcard (`"*"`) subagent routing**.

---

## Live UI Showcase

<table>
  <tr>
    <th width="42%">Native Model Picker (OmniSwarm Integrated)</th>
    <th width="58%">Live 5-Hour &amp; Weekly Quota Monitor (Multi-Account Pool)</th>
  </tr>
  <tr>
    <td align="center" valign="middle">
      <img src="assets/omniswarm_model_picker.png" alt="Antigravity Omni Native Model Picker" width="320">
    </td>
    <td align="center" valign="middle">
      <img src="assets/omniswarm_quota_monitor.png" alt="Antigravity Omni Live 5-Hour and Weekly Quota Monitor" width="520">
    </td>
  </tr>
</table>

---

## Verified Engineering Footprint &amp; Test Matrix

Measured against the production TypeScript build (`npm run build`), full Vitest suite (`npm test`), and ESLint check (`npm run lint`) on **Windows 11 `x64`**:

| Subsystem / Capability | Verified Result | Mechanism &amp; Notes |
|---|---|---|
| **Full Automated Test Suite** | **`1,900 passed` (`77 / 77` suites, `0` failed)** | Complete Vitest verification across proxy, translators, IPC, Settings UI, OAuth, and transactional deployment. |
| **Omni Sidecar Lifecycle** | **`10 / 10` passing (`omni-sidecar.test.ts`)** | Headless spawn (`--no-swarm`), healthy-instance reuse, dynamic free-port allocation, safe child-only stop, missing-binary graceful fallback. |
| **Encrypted Model Bootstrap** | **`3 / 3` passing (`omni-bootstrap.test.ts`)** | Idempotent upsert of 9 OmniSwarm models with `effortGroup` metadata, `cryptoStore` encryption, user-model preservation, zero plaintext token logs. |
| **23-Channel `omni:*` IPC Bridge** | **`6 / 6` passing (`omni-ipc.test.ts`)** | Main-process handlers for Engine, Accounts, Quota, Custom Providers, Routing, and Masked Token Security + atomic JSON writes. |
| **Native Settings UI (`Omni System`)** | **`4 / 4` passing (`omni-settings-ui.test.ts`)** | Sidebar injection (`OMNI → Omni System`), 5 sub-tabs, native theme parity, strict CSS motion guardrails (`prefers-reduced-motion`, no `transition: all`). |
| **Transactional Binary Bundler** | **`12 / 12` passing (`deploy-omni-bin.test.ts`)** | Explicit `--omni-bin`, auto-detection, `--no-omni-bin`, cross-platform binary naming, SHA-256 backup/verify, rollback on swap failure, &amp; clean `--restore`. |
| **Build &amp; Static Analysis** | **`0` TypeScript errors · `0` ESLint errors** | Clean `npx tsc` compilation and `npx eslint src/**/*.ts` verification. |

---

## Live Multi-Model Benchmark (All 9 Embedded OmniSwarm Models)

Measured live on **2026-12-26** (`Windows 11 x64`) against the bundled **`omniswarm.exe` `v1.1.0`** release engine (**OXYGEN-first Chat Mode**, **25 Antigravity tool schemas**, Hybrid Cursor `x-omni-use-cursor: 1`, and `omni.db` wire telemetry):

<p align="center">
  <img src="docs/benchmark-deepmind.png" alt="Antigravity Omni Multi-Model Benchmark (Google DeepMind Style)" width="100%">
</p>

| Model Configuration | Completed-Turn Accuracy | 1-Shot Burst Pass@1 *(0-retry, 1s)* | Median Turn Latency | Median First Thought | Delta Input Savings *(T1→T2)* | Zero-Refusal Rate | Verified `omni.db` Thinking Level |
|---|---:|---:|---:|---:|---:|---:|---|
| **`Gemini Helium (Medium)`** ★ | **`100.0%` (6/6)** | **`83.3%`** | **`10.8 s`** | `5.2 s` | `85.4%` | **`100%`** | `THINKING_LEVEL_MEDIUM` |
| **`Gemini 4 Neon (High)`** | **`100.0%` (6/6)** | `66.7%` | `15.1 s` | **`4.7 s`** | `85.4%` | **`100%`** | `THINKING_LEVEL_EXTENDED` |
| **`Gemini Helium (High)`** | **`100.0%` (6/6)** | `66.7%` | `11.7 s` | `6.1 s` | **`85.5%`** | **`100%`** | `THINKING_LEVEL_EXTENDED` |
| **`Gemini Auto (Smart)`** | **`100.0%` (6/6)** | **`83.3%`** | `11.0 s` | `4.8 s` | `85.4%` | **`100%`** | `THINKING_LEVEL_STANDARD` |
| `Gemini Helium (Low)` | `100.0%` (4/4) | `66.7%` | `12.3 s` | `5.8 s` | **`87.5%`** | `100%` | `THINKING_LEVEL_STANDARD` |
| `Gemini 4 Neon (Medium)` | `100.0%` (3/3) | `50.0%` | `15.4 s` | `5.2 s` | — | `100%` | `THINKING_LEVEL_MEDIUM` |
| `Gemini 4 Neon (Low)` | `100.0%` (3/3) | `50.0%` | `15.7 s` | `5.7 s` | — | `100%` | `THINKING_LEVEL_STANDARD` |
| `Helium Task` *(Task Mode)* | `100.0%` (6/6) | `83.3%` | `11.3 s` | **`4.7 s`** | `85.4%` | `100%` | `THINKING_LEVEL_STANDARD`* |
| `Neon Task` *(Task Mode)* | `100.0%` (6/6) | `66.7%` | `16.0 s` | `5.2 s` | **`85.5%`** | `100%` | `THINKING_LEVEL_STANDARD`* |

> **Key Takeaway for `agy-omni` Users:** Default templates (`templates/omniswarm/addon_settings.json`) now enable **`"omniHybridCursor": true`** (cutting Turn-2+ input size by **85.4%**) and route subagents to **`models/omniswarm-gemini-4-neon-medium`** &amp; **`models/omniswarm-gemini-helium-medium`** instead of Low-locked `*-task` (`*`). Vector SVG: [`docs/benchmark-deepmind.svg`](docs/benchmark-deepmind.svg).

> [!IMPORTANT]
> **Multi-Provider Support &amp; Muse 1.3 Spark Tooling Limitation:**
> - **Full Agentic Tool-Calling (File Edit, Terminal, Parallel Tools):** Supported on **Gemini (`Helium` / `Neon`)**, **Claude (`Sonnet 5.6` / `Haiku 5.5` / `Opus` / `Fable` — 200K context + live 5h/7d quota)**, and **OpenAI (`GPT-6` / `GPT-6 Mini` — 32K context on Free tier)**.
> - **Muse (`muse-1.3-spark` / Meta Hatch) — Standard Chat Mode + Official `Muse MCP Bridge` (`v1.2.6`):**
>   - **Chat / Writing / JSON Only (Default, Zero-Setup):** `muse-*` runs directly without `<omni_call>` memory pollution.
>   - **Coding / Local Files / Terminal / MCP Proxy (Must Pair MCP First):** Muse requires its official Custom MCP Connector for local tooling. Open **Settings → OmniSwarm → Gateway & Security → Muse MCP Bridge**, click **Enable Muse Bridge**, then click **`Auto-Pair to Muse (1-Click)`** (fills Secure Vault, grants `Always allow this site`, and verifies `Paired ✓` live without UI flicker). Choose **Native IDE Relay** (recommended for coding — Antigravity IDE handles diffs/approvals with zero direct disk access) or **Direct Bridge + Live Progress** (for autonomous proxy/EffectCraft workflows).
>   - **Pair Once vs. Re-Pair:** With a **permanent URL** (`Custom Public URL` such as ngrok static domain / Tailscale Funnel / Named Tunnel, or `Edge Relay WSS`), you **only pair once** and never need to re-pair after restarts. With the free **Cloudflare Quick Tunnel (`trycloudflare.com`)**, the random subdomain rotates on restart, so click **`Auto-Pair to Muse (1-Click)`** again when the URL changes.
>   - **Multiple Muse Accounts in Account Pool:** Every Muse account owns a separate Cloud VM, Secure Vault, and Egress Approvals list — pairing is **per account**, not shared across accounts. `Auto-Pair (1-Click)` targets the **first enabled Muse account** in your pool; for multi-account setups, pin/keep one primary Muse account enabled for MCP coding or pair each account using a permanent URL.

---

## Antigravity Omni vs. Separate External Gateway / Vanilla AGY

| Engineering Dimension | Vanilla AGY / Separate External Gateway | **Antigravity Omni (`agy-omni`)** | Key Takeaway |
|---|---|---|---|
| **Startup &amp; Runtime UX** | Must manually launch `OmniSwarm.exe` first and keep a second desktop app open | **Managed Headless Sidecar** (`omniswarm.exe serve --no-swarm`) auto-started &amp; cleanly stopped with Antigravity | **One app launch** — zero intermediary window |
| **Token &amp; Model Onboarding** | Manually copy `secret-token.txt` into `custom_models.json` for every model | **Idempotent `omniBootstrap.ts`** reads local token &amp; encrypts all 9 OmniSwarm models via `cryptoStore` automatically | **Zero manual API-key copy-paste** and zero plaintext secrets |
| **System Control Plane** | Context-switch to a separate browser dashboard (`:8765`) with mismatched theme | **Native `OMNI → Omni System` in Settings** with 5 sub-tabs matching Antigravity's native Light/Dark design tokens | **100% native UI parity** without raw iframes |
| **Port Conflict Handling** | Hardcoded `:8081` fails when another process holds the port | **Loopback-only (`127.0.0.1`)** health probe reuses live OmniSwarm or picks conflict-free ports dynamically | **Resilient startup** even alongside standalone daemons |
| **Context Efficiency** | Re-sends full 30–100 KB conversation histories on every follow-up turn | **Hybrid Cursor Routing (`x-omni-use-cursor: 1`)** + `x-omni-session-id` configurable directly in Settings | **Lower latency &amp; lower quota burn** on long threads |
| **Subagent Routing** | Manual per-subagent configuration or fixed default model | **Wildcard `"*"` Subagent Routing** (`"*" → models/omniswarm-gemini-4-neon-medium`, `"browser" → models/omniswarm-gemini-helium-medium`) + app-folder `addon_settings.json` fallback | **High-intelligence, fast subagents** (`browser`, `research`, `self`, custom) out of the box |
| **Patch &amp; Rollback Safety** | Destructive file overwrites with manual recovery | **Transactional `scripts/deploy.mjs`** with external restore point, integrity checks, `--omni-bin` bundling, &amp; atomic `--restore` | **Reversible, verifiable patching** on Windows/macOS/Linux |

---

## Native Settings UI (`OMNI → Omni System` — 5 Sub-Tabs)

Injected directly into Antigravity Desktop's native Settings sidebar under **OMNI → Omni System** (`src/customPreload.ts` + `src/omniIpc.ts`), inheriting Antigravity's native surface colors, borders, typography, and motion tokens:

| Sub-Tab | Controls &amp; Capabilities | Backed `omni:*` IPC Channels |
|---|---|---|
| **1. Overview &amp; Engine** | Live sidecar status (`running` / `reused` / `stopped` / `error`), PID, version, data directory, one-click **Restart Engine**, live **Doctor Diagnostics**, and model catalog re-sync. | `omni:engine-status`, `omni:engine-restart`, `omni:engine-doctor`, `omni:models-sync` |
| **2. Gemini Accounts** | View &amp; manage multi-account pool (`Pro` / `Plus` / `Free`), launch interactive browser login, import cookies, toggle/patch/delete accounts, clear cooldowns, verify all sessions, and inspect live 5h/weekly quotas (`/v1/quota`). | `omni:accounts-list`, `omni:accounts-login`, `omni:accounts-add-cookie`, `omni:accounts-patch`, `omni:accounts-delete`, `omni:accounts-clear-cooldown`, `omni:accounts-verify-all`, `omni:accounts-sync`, `omni:quota-get` |
| **3. Custom Providers** | Full **BYOK OpenAI-Compatible Provider Router**: list, upsert, and delete external providers (`env:VAR_NAME` supported), and run live **Scan Models from API Key** discovery. | `omni:providers-list`, `omni:providers-scan`, `omni:providers-upsert`, `omni:providers-delete` |
| **4. Routing &amp; Subagents** | Configure wildcard `"*"` and per-type subagent routing (`browser`, `research`, `self`), tier maps, thinking/effort levels, and **Hybrid Cursor (`x-omni-use-cursor: 1`)** toggle saved atomically to `addon_settings.json`. | `omni:routing-get`, `omni:routing-save` |
| **5. Gateway &amp; Security** | Inspect loopback gateway/admin/MCP ports (`127.0.0.1`), toggle **Offline Mode (Local-Only)** (`offlineMode: true` — instant local catalog + strict block on all non-loopback cloud requests), configure **Load Safeguard &amp; Normal-Usage Alerts** (`Conservative` / `Normal` / `Custom`), view/copy masked tokens, rotate MCP token, and review ToS safeguards. | `omni:gateway-status`, `omni:security-status`, `omni:load-status`, `omni:load-reset`, `storage:get-offline-mode`, `storage:set-offline-mode`, `omni:security-copy-token`, `omni:security-rotate-mcp-token` |

---

## Deep-Dive Engineering Layers

### 1. Managed Headless Sidecar (`src/omniSidecar.ts`)
- **Zero-Extension Loopback Architecture:** Spawns `omniswarm.exe serve --no-swarm` bound strictly to `127.0.0.1` (`DEFAULT_OMNI_GATEWAY_PORT = 8081`, `DEFAULT_OMNI_MCP_PORT = 8767`, `DEFAULT_OMNI_ADMIN_PORT = 8768`).
- **Smart Reuse &amp; Dynamic Port Allocation:** Checks if a healthy OmniSwarm instance is already running (`status: 'reused'`); if another unrelated process occupies a default port, allocates a free loopback port cleanly.
- **Ownership-Safe Teardown:** Tracks `managed: boolean` and stops only the child process it spawned on app quit, leaving externally launched daemons untouched.
- **Binary Discovery Order:** Explicit `--omni-bin` / `options.binaryPath` → `OMNISWARM_BIN` env var → `<resourcesPath>/bin/omniswarm(.exe)` → local data dir fallback.

### 2. Encrypted Model Auto-Bootstrap (`src/omniBootstrap.ts`)
- Upserts all **9 OmniSwarm model entries** (`omniswarm-gemini-auto`, `omniswarm-gemini-helium-{low,medium,high}`, `omniswarm-gemini-4-neon-{low,medium,high}`, `omniswarm-helium-task`, `omniswarm-neon-task`) with native `effortGroup` selectors and fallback chains.
- Encrypts the loopback gateway secret via `cryptoStore` (`ModelStore`), preserves user-added non-OmniSwarm models and enabled flags, and masks tokens (`maskOmniToken`) in every log line.

### 3. 23-Channel Main-Process IPC Bridge (`src/omniIpc.ts`)
- Exposes a strongly typed, error-normalized bridge across all **23 `omni:*` channels** between renderer Settings UI and OmniSwarm's local Admin/Gateway HTTP endpoints.
- Performs atomic temp-file-and-rename JSON persistence (`atomicWriteJson`) for `addon_settings.json` and keeps clipboard token copying strictly in the Electron main process.

### 4. Hybrid Cursor &amp; Wildcard Subagent Proxy (`src/proxy/customRequest.ts`, `src/proxy/subagentRouting.ts`, `src/addonSettings.ts`)
- **Hybrid Cursor Sessions:** Sends `x-omni-session-id` and (when enabled) `x-omni-use-cursor: 1` so OmniSwarm reuses upstream conversation cursors rather than re-uploading full prompt history.
- **Wildcard `"*"` Subagent Routing:** Exact subagent type matches take precedence, falling back to `subagentTypeMap["*"]` (recommended: `models/omniswarm-helium-task`), while explicit custom model selections remain unaffected.
- **Shared App-Folder Fallback:** If `%USERPROFILE%\.gemini\antigravity\addon_settings.json` is absent, `loadAddonSettings()` automatically reads `addon_settings.json` beside `Antigravity.exe`.

### 5. Transactional Patcher &amp; Binary Bundler (`scripts/deploy.mjs`)
- Patches Antigravity Desktop's `app.asar` and optional language server with external restore points and SHA-256 verification.
- Bundles `omniswarm.exe` into `resources/bin/` via `--omni-bin <path>` (or auto-detection), backs up any pre-existing binary, rolls back atomically on failure, and removes/restores cleanly on `--restore`.

---

## System Architecture &amp; Module Map

```mermaid
flowchart TB
    UI["Antigravity Desktop Settings UI<br/>Native Sidebar: OMNI -> Omni System (5 Sub-Tabs)"] -->|"23 omni:* IPC Channels"| IPC["Electron Main Process (src/omniIpc.ts)<br/>Auth-Masked Bridge + Atomic addon_settings.json"]
    BOOT["src/omniBootstrap.ts<br/>Encrypted ModelStore Auto-Sync (9 Models)"] --> STORE["custom_models.json + cryptoStore"]
    IPC --> SIDECAR["src/omniSidecar.ts<br/>Managed Headless Sidecar Lifecycle (127.0.0.1)"]
    PROXY["Local Proxy (src/proxy.ts)<br/>Hybrid Cursor (x-omni-use-cursor: 1) + Wildcard Subagents"] -->|"HTTP/SSE (:8081)"| ENGINE
    IPC -->|"Admin HTTP (:8768) + Quota (:8081)"| ENGINE["Embedded omniswarm.exe (--no-swarm)<br/>Pure Rust WebChannel v9 + NativeBrowserEngine + Custom Providers"]
    SIDECAR -.->|"spawn / health / clean stop"| ENGINE
```

### Runtime Startup &amp; Request Flow

```mermaid
sequenceDiagram
    participant AGY as Antigravity Desktop (Main)
    participant SC as omniSidecar.ts
    participant BS as omniBootstrap.ts
    participant OMNI as omniswarm.exe (--no-swarm)
    participant PX as Local Proxy + Settings UI

    AGY->>SC: startOmniSidecar() on app ready
    SC->>OMNI: Probe 127.0.0.1:8768/8081 or spawn headless binary
    OMNI-->>SC: Ready (status: running / reused)
    AGY->>BS: syncOmniSwarmModels()
    BS->>BS: Encrypt secret-token & upsert 9 OmniSwarm models
    PX->>OMNI: Chat request (x-omni-session-id + x-omni-use-cursor: 1)
    OMNI-->>PX: Streamed thinking + text + tool calls + /v1/quota
    AGY->>SC: stopOmniSidecar() on app quit (managed child only)
```

| Layer | Key Files | Responsibility |
|---|---|---|
| **Embedded Engine Lifecycle** | `src/omniSidecar.ts` | Headless `omniswarm.exe --no-swarm` spawn/reuse/port-selection/stop and loopback Admin/Gateway HTTP client. |
| **Model &amp; Secret Bootstrap** | `src/omniBootstrap.ts`, `src/modelStore.ts`, `src/cryptoStore.ts` | Idempotent encrypted upsert of all 9 OmniSwarm models with `effortGroup` metadata. |
| **Main-Process IPC Bridge** | `src/omniIpc.ts`, `src/customIpc.ts`, `src/ipcHandlers.ts` | 23 `omni:*` channels covering Engine, Accounts, Quota, Custom Providers, Routing, and Masked Token Security. |
| **Native Settings UI** | `src/customPreload.ts`, `src/desktop.ts`, `src/modelActions.ts` | Native `OMNI → Omni System` sidebar entry &amp; 5-tab UI synced to Antigravity theme tokens and motion rules. |
| **Local Proxy &amp; Routing** | `src/proxy.ts`, `src/proxy/customRequest.ts`, `src/proxy/subagentRouting.ts`, `src/addonSettings.ts` | Hybrid Cursor headers (`x-omni-use-cursor: 1`), wildcard `"*"` subagent routing, and multi-protocol translators. |
| **Transactional Deployer** | `scripts/deploy.mjs`, `templates/omniswarm/` | Patch/check/restore Antigravity resources, bundle `--omni-bin`, and provide secret-free configuration templates. |

---

## Complete Step-by-Step Setup, Build &amp; Deploy Guide

### 🤖 One-Prompt Setup for AI Coding Agents (Antigravity / Codex / Claude Code / Cursor)

Prefer letting an AI agent set up **Antigravity Omni (`agy-omni`)** for you automatically? Copy and paste the prompt below into your coding agent:

```text
Install and deploy Antigravity Omni (https://github.com/iqsanazhr/agy-omni) on my machine safely by following these exact steps:

1. Check prerequisites: verify Node.js >= 22.12.0 (`node -v`) and Git (`git --version`). Stop and tell me what to install if either is missing.
2. Locate my Antigravity Desktop `resources` folder (check `%LOCALAPPDATA%\Programs\antigravity\resources` and `C:\Apps\Antigravity-AddModel\resources` on Windows, or ask me if installed elsewhere / on macOS or Linux).
3. Clone `https://github.com/iqsanazhr/agy-omni.git` into a clean working folder, then run:
   - `npm install`
   - `npm run build`
   - `npx vitest run src/__tests__/omni-sidecar.test.ts src/__tests__/omni-bootstrap.test.ts src/__tests__/omni-ipc.test.ts src/__tests__/omni-settings-ui.test.ts src/__tests__/deploy-omni-bin.test.ts`
4. Obtain the headless `omniswarm` engine binary:
   - On Windows x64: download `omniswarm.exe` and `SHA256SUMS.txt` from `https://github.com/iqsanazhr/agy-omni/releases/latest/download/omniswarm.exe` and `https://github.com/iqsanazhr/agy-omni/releases/latest/download/SHA256SUMS.txt`, and verify the SHA-256 hash matches exactly before continuing.
   - On macOS/Linux (or if I ask to build from source): clone `https://github.com/iqsanazhr/omniswarm.git` and run `cargo build --release --bin omniswarm`.
5. Run a non-destructive pre-check first:
   `node scripts/deploy.mjs --check --resources "<ANTIGRAVITY_RESOURCES_PATH>"`
6. Check if Antigravity Desktop is currently running. If it is running (or if you are running inside Antigravity), DO NOT force-kill it — pause and give me the exact deploy command to run after I close Antigravity, OR wait for me to confirm it is closed:
   `node scripts/deploy.mjs --patch-language-server --omni-bin ".\omniswarm.exe" --resources "<ANTIGRAVITY_RESOURCES_PATH>"`
7. Optionally ask me if I want to copy `templates/omniswarm/addon_settings.json` to `%USERPROFILE%\.gemini\antigravity\addon_settings.json` (wildcard `"*"` subagent routing -> `models/omniswarm-helium-task`) without overwriting existing custom settings silently.
8. Security rules: never print, log, or commit any tokens, cookies, or API keys; keep all bindings strictly on `127.0.0.1`. Once deployed, summarize the installed paths and remind me to reopen Antigravity Desktop and sign in via Settings -> OMNI -> Omni System -> Gemini Accounts.
```

---

### Prerequisites
- **OS:** Windows 11 `x64` *(macOS &amp; Linux also supported for patching &amp; development)*
- **Node.js:** `22.12.0+` (`node -v`) and **Git** (`git --version`)
- **Antigravity Desktop:** Installed locally (standard per-user install or standalone folder)
- **Chromium / Microsoft Edge:** Installed locally *(auto-discovered by OmniSwarm's `NativeBrowserEngine` — zero browser extensions required)*
- **Rust Toolchain *(Optional)*:** Only needed if you prefer compiling `omniswarm` from source instead of downloading the prebuilt release binary

> **Why is `omniswarm.exe` not committed inside git history?**  
> To keep `git clone` fast and lightweight, the compiled ~11 MB binary is excluded via `.gitignore` and distributed via **[GitHub Releases](https://github.com/iqsanazhr/agy-omni/releases/latest)** (with SHA-256 checksums), then bundled cleanly into Antigravity at deploy time via `--omni-bin`.

---

### Step 1 — Clone &amp; Build `agy-omni`

```powershell
# 1. Clone the repository
git clone https://github.com/iqsanazhr/agy-omni.git
Set-Location .\agy-omni

# 2. Install dependencies
npm install

# 3. Compile TypeScript (src/ -> dist/)
npm run build

# 4. (Optional) Verify full test suite (77 suites / 1,900 tests) & lint
npm test
npm run lint
```

---

### Step 2 — Get the `omniswarm` Engine Binary

Choose **Option A** (fastest, Windows `x64` — no Rust required) or **Option B** (compile from source on Windows / macOS / Linux):

#### Option A: Download Prebuilt Binary from GitHub Releases *(Recommended for Windows)*
```powershell
# Download omniswarm.exe and its official SHA-256 checksum
Invoke-WebRequest "https://github.com/iqsanazhr/agy-omni/releases/latest/download/omniswarm.exe" -OutFile ".\omniswarm.exe"
Invoke-WebRequest "https://github.com/iqsanazhr/agy-omni/releases/latest/download/SHA256SUMS.txt" -OutFile ".\SHA256SUMS.txt"

# Verify SHA-256 integrity (hashes must match)
(Get-FileHash .\omniswarm.exe -Algorithm SHA256).Hash.ToLower()
Get-Content .\SHA256SUMS.txt
```

#### Option B: Build `omniswarm` From Source *(Any OS)*
```powershell
git clone https://github.com/iqsanazhr/omniswarm.git ..\omniswarm
Set-Location ..\omniswarm
cargo build --release --bin omniswarm
# Compiled binary: ..\omniswarm\target\release\omniswarm.exe (or omniswarm on macOS/Linux)
Set-Location ..\agy-omni
```

---

### Step 3 — Locate Your Antigravity `resources` Folder &amp; Close the App

Before patching, **close every running Antigravity Desktop window** so `app.asar` and the language server are not locked:

```powershell
# Check if Antigravity is still running
Get-Process | Where-Object { $_.ProcessName -match 'antigravity' } | Select-Object ProcessName, Id
```

Find your Antigravity Desktop `resources` directory (pick the one that exists on your machine):
- **Default per-user install (Windows):** `"$env:LOCALAPPDATA\Programs\antigravity\resources"`
- **Standalone / shared install (Windows):** `"C:\Apps\Antigravity-AddModel\resources"`

Run a non-destructive pre-check first:
```powershell
$Resources = "$env:LOCALAPPDATA\Programs\antigravity\resources"
# Or: $Resources = "C:\Apps\Antigravity-AddModel\resources"

node scripts/deploy.mjs --check --resources $Resources
```

---

### Step 4 — Patch Antigravity &amp; Bundle `omniswarm.exe`

Run the transactional deployer (use **PowerShell as Administrator** if your Antigravity folder is inside a protected path such as `C:\Program Files\`):

```powershell
node scripts/deploy.mjs `
  --patch-language-server `
  --omni-bin ".\omniswarm.exe" `
  --resources $Resources
```

What `deploy.mjs` does automatically:
1. Saves an external SHA-256-verified restore backup outside the app folder.
2. Patches `app.asar` with Antigravity Omni (`omniSidecar`, `omniBootstrap`, `omniIpc`, native `Omni System` UI, and local proxy).
3. Patches the language server endpoint transactionally (`--patch-language-server`).
4. Copies `omniswarm.exe` into `<resources>\bin\omniswarm.exe` with rollback protection on failure.

Useful `scripts/deploy.mjs` flags:

| Flag | Purpose |
|---|---|
| `--omni-bin <path>` | Explicitly bundles the given `omniswarm.exe` (or `omniswarm` on macOS/Linux) into `resources/bin/` with SHA-256 backup/rollback tracking. |
| `--no-omni-bin` | Skips bundling the OmniSwarm binary (useful when managing the binary externally via `OMNISWARM_BIN`). |
| `--patch-language-server` | Transactionally patches the language server endpoint alongside `app.asar`. |
| `--resources <path>` | Explicitly targets a specific Antigravity `resources` directory. |
| `--check` | Verifies current patch and restore-point integrity without modifying files. |
| `--restore` | Cleanly restores the original Antigravity installation and removes/restores the bundled OmniSwarm binary. |

#### Optional: Apply Recommended Subagent Defaults Template
Pre-configure wildcard subagent routing (`"*"` → `models/omniswarm-helium-task`) before launching:

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\.gemini\antigravity" | Out-Null
Copy-Item "templates\omniswarm\addon_settings.json" "$env:USERPROFILE\.gemini\antigravity\addon_settings.json" -Force

# Optional shared fallback beside Antigravity.exe (useful on multi-profile Windows PCs)
$AppRoot = Split-Path -Parent $Resources
Copy-Item "templates\omniswarm\addon_settings.json" (Join-Path $AppRoot "addon_settings.json") -Force
```

---

### Step 5 — First-Run Configuration Inside Antigravity Desktop

Launch **Antigravity Desktop** normally — **you do not need to open OmniSwarm separately** and **you do not need to edit `custom_models.json` manually**:

1. **Automatic Sidecar &amp; Model Bootstrap:** On startup, `omniSidecar.ts` launches `<resources>\bin\omniswarm.exe serve --no-swarm` on `127.0.0.1` and `omniBootstrap.ts` encrypts the local gateway token via `cryptoStore` and syncs all **9 OmniSwarm models** (`Auto`, `Helium Low/Med/High`, `Neon Low/Med/High`, `Helium Task`, `Neon Task`) into the model picker.
2. **Open `Settings → OMNI → Omni System`** in Antigravity Desktop and verify each tab:
   - **Overview &amp; Engine:** Confirm status is **`running`** (or **`reused`**). Click **Run Doctor** to verify Chromium, SQLite FTS5, and catalog readiness.
   - **Gemini Accounts:** Click **Login with Browser** (or **Add Cookie**) using a **dedicated secondary Google account**, then click **Verify All / Sync** and check that your live 5-hour &amp; weekly quotas appear.
   - **Routing &amp; Subagents:** Enable **Hybrid Cursor (`x-omni-use-cursor: 1`)** and set wildcard **`*`** subagent routing to **`models/omniswarm-helium-task`** (recommended for fast, stable `browser` / `research` / `self` subagents).
   - **Custom Providers *(Optional BYOK)*:** Add any OpenAI-compatible provider URL + API key (or `env:YOUR_API_KEY_VAR`) and click **Scan Models** to expose external models directly in Antigravity.
   - **Gateway &amp; Security:** Inspect active loopback ports (`127.0.0.1`) and copy/rotate local tokens safely (tokens stay masked in UI &amp; logs).
3. **Select a Model &amp; Start Chatting:** Pick **`OmniSwarm Neon`** / **`OmniSwarm Helium`** / **`OmniSwarm Neon Task`** in the Antigravity model picker — live quotas, thinking traces, tool calling, and Hybrid Cursor sessions work automatically.

---

### Step 6 — Updating, Reverting &amp; Troubleshooting

#### Updating After an Antigravity Desktop or `agy-omni` Update
```powershell
Set-Location .\agy-omni
git pull origin main
npm install
npm run build
# Close Antigravity Desktop, then re-apply the patch:
node scripts/deploy.mjs --patch-language-server --omni-bin ".\omniswarm.exe" --resources $Resources
```

#### Completely Reverting to Vanilla Antigravity Desktop
```powershell
# Close Antigravity Desktop first, then restore pristine original bytes & remove bundled binary:
node scripts/deploy.mjs --restore --resources $Resources
```

#### Quick Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| **Omni System shows `status: error` / binary missing** | `omniswarm.exe` was not bundled or `OMNISWARM_BIN` is unset. | Re-run `deploy.mjs` with `--omni-bin ".\omniswarm.exe"` (or set `OMNISWARM_BIN`). |
| **`EACCES` / `Access is denied` during `deploy.mjs`** | Antigravity is still running (file lock) or installed under a protected folder. | Close all `Antigravity.exe` processes (`Task Manager` / `Stop-Process`), and run PowerShell **as Administrator** if under `C:\Program Files`. |
| **Models do not appear in the model picker** | First-run sync ran before the sidecar finished initializing. | Open **Settings → OMNI → Omni System → Overview &amp; Engine**, click **Sync Models**, then restart Antigravity Desktop. |
| **Port `8081` or `8768` already in use** | Another standalone `OmniSwarm.exe` or local service holds the port. | `omniSidecar.ts` automatically reuses a healthy OmniSwarm daemon (`status: reused`) or dynamically allocates free `127.0.0.1` ports if occupied by another app. |
| **Quota or account errors on Gemini Web** | Expired session cookie or temporary Google rate limit. | Open **Settings → OMNI → Omni System → Gemini Accounts**, click **Login with Browser** to refresh the session, or add an official API in **Custom Providers**. |

---

## npm Scripts &amp; Environment Variables

### Key `npm` Scripts

| Script | Command | Description |
|---|---|---|
| **Build** | `npm run build` | Compiles TypeScript (`src/` → `dist/`). |
| **Test** | `npm test` | Executes all 77 Vitest test suites (`1,900` tests). |
| **Lint** | `npm run lint` | Runs ESLint across `src/**/*.ts`. |
| **Patch Check** | `npm run patch:check` | Verifies installed Antigravity patch integrity (`scripts/deploy.mjs --check`). |
| **Patch Restore** | `npm run patch:restore` | Restores original Antigravity binaries and archive (`scripts/deploy.mjs --restore`). |
| **Doctor** | `npm run doctor` | Diagnoses local Antigravity &amp; proxy installation health. |

### Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `OMNISWARM_BIN` | `<resources>/bin/omniswarm.exe` | Overrides the path to the embedded `omniswarm` binary. |
| `OMNISWARM_DATA_DIR` | `%LOCALAPPDATA%\OmniSwarm` (or legacy `GeminiOmni`) | Overrides where OmniSwarm stores `config.json`, `omni.db`, `cdp-profiles/`, and local tokens. |
| `ANTIGRAVITY_ADDON_STATE_DIR` | External per-user state dir | Overrides where transactional deploy backups and restore manifests are kept. |

---

## ⚠️ Google Terms of Service (ToS) Risks &amp; Risk Mitigation

> **Disclaimer:** Antigravity Omni (`agy-omni`) is an independent open-source project and is **not affiliated with, endorsed by, or sponsored by Google**. When using the embedded OmniSwarm Gemini Web transport, requests interact with consumer `gemini.google.com` sessions rather than the official paid Gemini Developer API or Vertex AI.

### Key Risks &amp; Recommended Safeguards
1. **Unofficial Antigravity Desktop Client Patching (AGY ToS):** Modifying `app.asar` or the Antigravity language server via `scripts/deploy.mjs` is an unofficial client modification and is generally outside proprietary desktop client Terms of Service regardless of online/offline status. Keep an unmodified copy of Antigravity Desktop separate from patched installations and use at your own risk.
2. **Gemini Web ToS &amp; Automated-Pattern Detection Risk:** Even over real browser transport, agentic workloads (large structured JSON tool schemas, rapid multi-turn intervals, and multi-account failover from one IP/device) can still be distinguished from manual web usage and may lead to rate limits, temporary soft-blocks, or account restrictions.
3. **Offline Mode (Local-Only Runtime):** Toggle **`Offline mode: On (Local only)`** (in Custom Models toolbar or **Settings → OMNI → Omni System → Gateway &amp; Security**, saved as `"offlineMode": true` in `addon_settings.json`) to serve local loopback models (**Ollama / LM Studio / llama.cpp** on `127.0.0.1` / `localhost`) with **0 ms local catalog**, skip auto-updater network checks, and block all outbound Google Cloud Code / remote API requests. *(Note: reduces online server exposure during local work; initial Antigravity login still requires a prior signed-in session, and patching the client itself remains unofficial.)*
4. **Enable Built-In Load Safeguard &amp; Overload Alerts:** Configure **Settings → OMNI → Omni System → Gateway &amp; Security → Load Safeguard** (`Conservative` profile: `1×` concurrency, `4s` pacing, `5 req/min` &amp; `35 req/hr` normal thresholds, optional auto-pause on overload) so the client warns you immediately when session traffic exceeds normal personal load.
5. **Use a Dedicated / Secondary Google Account:** Never bind your primary personal or business Google account (housing critical Gmail, Drive, or Workspace data) to web-session automation.
6. **Enable Hybrid Cursor &amp; Lightweight Subagent Routing:** Turn on **Hybrid Cursor (`x-omni-use-cursor: 1`)** to cut Turn-2+ context payloads by ~85% and avoid unnecessary quota burn.
7. **Loopback-Only &amp; Zero Secret Leakage:** All embedded ports bind strictly to `127.0.0.1`, tokens are encrypted via `cryptoStore` and masked in UI/logs, and `.env*` / `*token*.txt` / `cookies.json` are ignored by `.gitignore`. Never bypass CAPTCHAs or share session cookies.
8. **ToS-Compliant &amp; Zero-API-Key Alternatives:** For production or zero-ToS-risk coding workflows, use **official Google OAuth developer tools** (e.g., **Gemini CLI / Gemini Code Assist**), **local open-weights models** via **Ollama / LM Studio** (`gemma4`, `qwen3-coder:30b` on `http://127.0.0.1:11434/v1`), or official APIs (**Google AI Studio / Vertex AI**, **OpenAI**, **Anthropic**, **OpenRouter**) under **Custom Providers**.
