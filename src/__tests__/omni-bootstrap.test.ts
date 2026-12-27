import { afterEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ModelStore, readModelConfig } from '../modelStore';
import * as cryptoStore from '../cryptoStore';
import { OMNISWARM_MODEL_TEMPLATES, syncOmniSwarmModels } from '../omniBootstrap';

const logSpies = vi.hoisted(() => ({
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  debug: vi.fn(),
}));
vi.mock('electron-log', () => ({ default: logSpies }));

const tempDirs: string[] = [];

function makeTempDir(prefix = 'omni-bootstrap-test-'): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  vi.clearAllMocks();
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('omniBootstrap syncOmniSwarmModels', () => {
  it('skips cleanly when secret-token.txt is missing or empty', async () => {
    const dataDir = makeTempDir('omni-data-');
    const configDir = makeTempDir('omni-cfg-');

    const missing = await syncOmniSwarmModels({ dataDir, configDir });
    expect(missing).toEqual({
      synced: 0,
      updated: 0,
      skipped: true,
      reason: 'secret-token.txt not found or empty',
    });
    expect(fs.existsSync(path.join(configDir, 'custom_models.json'))).toBe(false);

    fs.writeFileSync(path.join(dataDir, 'secret-token.txt'), '   \n', 'utf8');
    const empty = await syncOmniSwarmModels({ dataDir, configDir });
    expect(empty.skipped).toBe(true);
  });

  it('upserts all 9 OmniSwarm models encrypted, preserves user models and effortGroup metadata, and never logs plaintext token', async () => {
    const dataDir = makeTempDir('omni-data-');
    const configDir = makeTempDir('omni-cfg-');
    const secretToken = 'omni_secret_token_do_not_leak_987654';
    fs.writeFileSync(path.join(dataDir, 'secret-token.txt'), `${secretToken}\n`, 'utf8');

    // Seed a non-OmniSwarm user model first
    cryptoStore.configureCredentialDirectory(configDir);
    const modelsFile = path.join(configDir, 'custom_models.json');
    const store = new ModelStore(modelsFile, {
      encryptString: cryptoStore.encryptString,
      decryptString: cryptoStore.decryptString,
    });
    store.save({
      name: 'models/user-custom-gpt',
      displayName: 'User Custom GPT',
      provider: 'openai',
      apiUrl: 'https://api.example.com/v1',
      apiKey: 'user-secret-key',
      externalModelName: 'gpt-custom',
      enabled: true,
    });

    const first = await syncOmniSwarmModels({ dataDir, configDir, gatewayPort: 8081 });
    expect(first).toEqual({ synced: 9, updated: 0, skipped: false });

    // Verify raw file on disk does not contain plaintext secretToken
    const rawDisk = fs.readFileSync(modelsFile, 'utf8');
    expect(rawDisk).not.toContain(secretToken);
    expect(rawDisk).not.toContain('user-secret-key');

    // Verify logs do not contain plaintext secretToken
    const allLogs = [...logSpies.info.mock.calls, ...logSpies.warn.mock.calls, ...logSpies.error.mock.calls]
      .flat()
      .join(' ');
    expect(allLogs).not.toContain(secretToken);

    const saved = readModelConfig(modelsFile);
    expect(saved).toHaveLength(10);

    // Non-OmniSwarm model preserved
    const userModel = saved.find((m) => m.name === 'models/user-custom-gpt');
    expect(userModel).toBeDefined();
    expect(userModel?.apiUrl).toBe('https://api.example.com/v1');
    expect(cryptoStore.decryptString(String(userModel?.apiKey))).toBe('user-secret-key');

    // All 9 OmniSwarm models present with encrypted keys and expected effortGroup metadata
    const expectedNames = OMNISWARM_MODEL_TEMPLATES.map((t) => t.name);
    expect(expectedNames).toEqual([
      'models/omniswarm-gemini-helium-low',
      'models/omniswarm-gemini-helium-medium',
      'models/omniswarm-gemini-helium-high',
      'models/omniswarm-gemini-4-neon-low',
      'models/omniswarm-gemini-4-neon-medium',
      'models/omniswarm-gemini-4-neon-high',
      'models/omniswarm-gemini-auto',
      'models/omniswarm-helium-task',
      'models/omniswarm-neon-task',
    ]);

    for (const name of expectedNames) {
      const entry = saved.find((m) => m.name === name);
      expect(entry).toBeDefined();
      expect(entry?.apiUrl).toBe('http://127.0.0.1:8081/v1');
      expect(entry?.encrypted).toBe(true);
      expect(cryptoStore.decryptString(String(entry?.apiKey))).toBe(secretToken);
    }

    const heliumHigh = saved.find((m) => m.name === 'models/omniswarm-gemini-helium-high');
    expect(heliumHigh?.effortGroup).toEqual({
      id: 'omni-gemini-helium',
      displayName: 'OmniSwarm Helium',
      suffix: 'high',
      label: 'High',
    });
    const neonMedium = saved.find((m) => m.name === 'models/omniswarm-gemini-4-neon-medium');
    expect(neonMedium?.effortGroup).toEqual({
      id: 'omni-gemini-4-neon',
      displayName: 'OmniSwarm Neon',
      suffix: 'medium',
      label: 'Medium',
    });

    // Idempotent second run makes zero changes
    const second = await syncOmniSwarmModels({ dataDir, configDir, gatewayPort: 8081 });
    expect(second).toEqual({ synced: 0, updated: 0, skipped: false });
  });

  it('updates OmniSwarm models when gatewayPort or secretToken changes while preserving user enabled flag', async () => {
    const dataDir = makeTempDir('omni-data-');
    const configDir = makeTempDir('omni-cfg-');
    fs.writeFileSync(path.join(dataDir, 'secret-token.txt'), 'token-v1-abcdefgh', 'utf8');

    await syncOmniSwarmModels({ dataDir, configDir, gatewayPort: 8081 });

    // Disable one OmniSwarm model as a user preference
    const modelsFile = path.join(configDir, 'custom_models.json');
    cryptoStore.configureCredentialDirectory(configDir);
    const store = new ModelStore(modelsFile, {
      encryptString: cryptoStore.encryptString,
      decryptString: cryptoStore.decryptString,
    });
    const autoModel = store.read().find((m) => m.name === 'models/omniswarm-gemini-auto')!;
    store.save({ ...autoModel, apiKey: '********', enabled: false });

    // Rotate token and port
    fs.writeFileSync(path.join(dataDir, 'secret-token.txt'), 'token-v2-ijklmnop', 'utf8');
    const updated = await syncOmniSwarmModels({ dataDir, configDir, gatewayPort: 18081 });
    expect(updated).toEqual({ synced: 0, updated: 9, skipped: false });

    const after = readModelConfig(modelsFile);
    const updatedAuto = after.find((m) => m.name === 'models/omniswarm-gemini-auto');
    expect(updatedAuto?.apiUrl).toBe(`http://127.0.0.1:${18081}/v1`);
    expect(updatedAuto?.enabled).toBe(false);
    expect(cryptoStore.decryptString(String(updatedAuto?.apiKey))).toBe('token-v2-ijklmnop');
  });

  it('dynamically syncs discovered OpenAI and Muse models from /v1/models into custom_models.json', async () => {
    const dataDir = makeTempDir('omni-data-');
    const configDir = makeTempDir('omni-cfg-');
    fs.writeFileSync(path.join(dataDir, 'secret-token.txt'), 'token-multi-provider-1234', 'utf8');

    const res = await syncOmniSwarmModels({
      dataDir,
      configDir,
      gatewayPort: 8081,
      discoveredModels: [
        { id: 'gemini-helium', provider: 'gemini', display_name: 'Helium' },
        { id: 'auto', provider: 'openai', display_name: 'ChatGPT Auto (auto)' },
        { id: 'research', provider: 'openai', display_name: 'ChatGPT Deep Research (research)' },
        { id: 'gpt-6-t-mini-mini', provider: 'openai', display_name: 'Noise' },
        { id: 'gpt-6', provider: 'openai', display_name: 'ChatGPT GPT-6 (gpt-6)' },
        { id: 'gpt-6-mini', provider: 'openai', display_name: 'ChatGPT GPT-6 Mini (gpt-6-mini)' },
        { id: 'gpt-6-t-mini', provider: 'openai', display_name: 'ChatGPT GPT-6 Thinking (gpt-6-t-mini)', supports_thinking_level: true },
        { id: 'muse-1.3-spark', provider: 'muse', display_name: 'Muse 1.3 Spark (Meta Hatch)' },
      ],
    });
    expect(res).toEqual({ synced: 13, updated: 0, skipped: false });

    const models = readModelConfig(path.join(configDir, 'custom_models.json'));
    const gpt6 = models.find((m) => m.name === 'models/omniswarm-openai-gpt-6');
    const gpt6Mini = models.find((m) => m.name === 'models/omniswarm-openai-gpt-6-mini');
    const gpt6Think = models.find((m) => m.name === 'models/omniswarm-openai-gpt-6-t-mini');
    const muse = models.find((m) => m.name === 'models/omniswarm-muse-muse-1.3-spark');
    expect(gpt6?.displayName).toBe('ChatGPT GPT-6');
    expect(gpt6?.externalModelName).toBe('gpt-6');
    expect(gpt6?.fallbackModels).toEqual(['models/omniswarm-openai-gpt-6-mini']);
    expect(gpt6Mini?.displayName).toBe('ChatGPT GPT-6 Mini');
    expect(gpt6Think?.supportsThinking).toBe(true);
    expect(gpt6Think?.contextWindow).toBe(256_000);
    expect(muse?.displayName).toBe('Muse 1.3 Spark');
    expect(muse?.externalModelName).toBe('muse-1.3-spark');
    expect(models.find((m) => m.externalModelName === 'auto')).toBeUndefined();
    expect(models.find((m) => m.externalModelName === 'research')).toBeUndefined();
  });
});
