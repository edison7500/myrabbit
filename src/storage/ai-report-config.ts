import { normalizeOllamaConfig, type OllamaConfig } from './ollama-config';

export type AiReportProvider = 'ollama' | 'openrouter';
export type OpenRouterConfig = { model: string; apiKey: string };
export type AiReportConfig = ({ provider: 'ollama' } & OllamaConfig) |
  ({ provider: 'openrouter' } & OpenRouterConfig);

export type AiReportRecord = Readonly<{
  version: 2;
  activeProvider: AiReportProvider | null;
  ollama: OllamaConfig | null;
  openrouter: OpenRouterConfig | null;
}>;

export const emptyAiReportRecord: AiReportRecord = {
  version: 2,
  activeProvider: null,
  ollama: null,
  openrouter: null,
};

export function normalizeOpenRouterKey(value: string): string {
  const apiKey = value.trim();
  if (!apiKey) throw new Error('Enter an OpenRouter API key.');
  if (/[^\x21-\x7e]/.test(apiKey)) throw new Error('Paste only the OpenRouter API key, without spaces or the Bearer prefix.');
  return apiKey;
}

export function normalizeOpenRouterConfig(config: OpenRouterConfig): OpenRouterConfig {
  const apiKey = normalizeOpenRouterKey(config.apiKey);
  const model = config.model.trim();
  if (!model) throw new Error('Select an OpenRouter model.');
  return { apiKey, model };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function invalidSettings() {
  return new Error('The saved AI report settings are invalid.');
}

function storedOllamaConfig(value: unknown): OllamaConfig {
  if (!isRecord(value) || typeof value.baseUrl !== 'string' || typeof value.model !== 'string' || typeof value.apiKey !== 'string') {
    throw invalidSettings();
  }
  return normalizeOllamaConfig({ baseUrl: value.baseUrl, model: value.model, apiKey: value.apiKey });
}

function storedOpenRouterConfig(value: unknown): OpenRouterConfig {
  if (!isRecord(value) || typeof value.model !== 'string' || typeof value.apiKey !== 'string') throw invalidSettings();
  return normalizeOpenRouterConfig({ model: value.model, apiKey: value.apiKey });
}

export function parseAiReportRecord(stored: string | null): AiReportRecord {
  if (stored === null) return emptyAiReportRecord;
  try {
    const value: unknown = JSON.parse(stored);
    if (!isRecord(value)) throw invalidSettings();
    if (!Object.hasOwn(value, 'version')) {
      return { ...emptyAiReportRecord, activeProvider: 'ollama', ollama: storedOllamaConfig(value) };
    }
    if (value.version !== 2) throw invalidSettings();

    const activeProvider = value.activeProvider;
    if (activeProvider !== null && activeProvider !== 'ollama' && activeProvider !== 'openrouter') throw invalidSettings();
    const record: AiReportRecord = {
      version: 2,
      activeProvider,
      ollama: value.ollama === null ? null : storedOllamaConfig(value.ollama),
      openrouter: value.openrouter === null ? null : storedOpenRouterConfig(value.openrouter),
    };
    if (activeProvider && record[activeProvider] === null) throw invalidSettings();
    return record;
  } catch {
    throw invalidSettings();
  }
}

export function getSavedAiReportConfig(record: AiReportRecord, provider = record.activeProvider): AiReportConfig | null {
  if (provider === 'ollama' && record.ollama) return { provider, ...record.ollama };
  if (provider === 'openrouter' && record.openrouter) return { provider, ...record.openrouter };
  return null;
}

export function withSavedAiReportConfig(record: AiReportRecord, config: AiReportConfig): AiReportRecord {
  return config.provider === 'ollama'
    ? { ...record, ollama: normalizeOllamaConfig(config), activeProvider: 'ollama' }
    : { ...record, openrouter: normalizeOpenRouterConfig(config), activeProvider: 'openrouter' };
}

export function withActiveAiReportProvider(record: AiReportRecord, provider: AiReportProvider): AiReportRecord {
  if (!record[provider]) throw new Error('Save settings for this AI report provider first.');
  return record.activeProvider === provider ? record : { ...record, activeProvider: provider };
}

export function withoutAiReportConfig(record: AiReportRecord, provider: AiReportProvider): AiReportRecord {
  if (!record[provider]) return record;
  return { ...record, [provider]: null, activeProvider: record.activeProvider === provider ? null : record.activeProvider };
}
