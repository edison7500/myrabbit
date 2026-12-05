import { normalizeAiReportGenerationOptions, type AiReportGenerationOptions } from './ai-report-options';
import { normalizeCustomAIConfig, type CustomAIConfig } from './custom-ai-config';
import { normalizeOllamaConfig, type OllamaConfig } from './ollama-config';

const aiReportProviders = ['ollama', 'openrouter', 'custom'] as const;
export type AiReportProvider = typeof aiReportProviders[number];
export type OpenRouterConfig = { model: string; apiKey: string } & AiReportGenerationOptions;
export type AiReportConfig = ({ provider: 'ollama' } & OllamaConfig) |
  ({ provider: 'openrouter' } & OpenRouterConfig) |
  ({ provider: 'custom' } & CustomAIConfig);

export type AiReportRecord = Readonly<{
  version: 3;
  activeProvider: AiReportProvider | null;
  ollama: OllamaConfig | null;
  openrouter: OpenRouterConfig | null;
  custom: CustomAIConfig | null;
}>;

export const emptyAiReportRecord: AiReportRecord = {
  version: 3,
  activeProvider: null,
  ollama: null,
  openrouter: null,
  custom: null,
};

export function isAiReportProvider(value: unknown): value is AiReportProvider {
  return aiReportProviders.some(provider => value === provider);
}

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
  return { apiKey, model, ...normalizeAiReportGenerationOptions(config) };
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
  return normalizeOllamaConfig({ baseUrl: value.baseUrl, model: value.model, apiKey: value.apiKey, ...normalizeAiReportGenerationOptions(value) });
}

function storedOpenRouterConfig(value: unknown): OpenRouterConfig {
  if (!isRecord(value) || typeof value.model !== 'string' || typeof value.apiKey !== 'string') throw invalidSettings();
  return normalizeOpenRouterConfig({ model: value.model, apiKey: value.apiKey, ...normalizeAiReportGenerationOptions(value) });
}

function storedCustomConfig(value: unknown): CustomAIConfig {
  if (!isRecord(value) || typeof value.baseUrl !== 'string' || typeof value.model !== 'string' || typeof value.apiKey !== 'string') {
    throw invalidSettings();
  }
  return normalizeCustomAIConfig({ baseUrl: value.baseUrl, model: value.model, apiKey: value.apiKey, ...normalizeAiReportGenerationOptions(value) });
}

export function parseAiReportRecord(stored: string | null): AiReportRecord {
  if (stored === null) return emptyAiReportRecord;
  try {
    const value: unknown = JSON.parse(stored);
    if (!isRecord(value)) throw invalidSettings();
    if (!Object.hasOwn(value, 'version')) {
      return { ...emptyAiReportRecord, activeProvider: 'ollama', ollama: storedOllamaConfig(value) };
    }
    if (value.version !== 2 && value.version !== 3) throw invalidSettings();

    const activeProvider = value.activeProvider;
    if (activeProvider !== null && !isAiReportProvider(activeProvider)) throw invalidSettings();
    const record: AiReportRecord = {
      version: 3,
      activeProvider,
      ollama: value.ollama === null ? null : storedOllamaConfig(value.ollama),
      openrouter: value.openrouter === null ? null : storedOpenRouterConfig(value.openrouter),
      custom: value.version === 2 || value.custom === null ? null : storedCustomConfig(value.custom),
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
  if (provider === 'custom' && record.custom) return { provider, ...record.custom };
  return null;
}

export function withSavedAiReportConfig(record: AiReportRecord, config: AiReportConfig): AiReportRecord {
  switch (config.provider) {
    case 'ollama':
      return { ...record, ollama: normalizeOllamaConfig(config), activeProvider: 'ollama' };
    case 'openrouter':
      return { ...record, openrouter: normalizeOpenRouterConfig(config), activeProvider: 'openrouter' };
    case 'custom':
      return { ...record, custom: normalizeCustomAIConfig(config), activeProvider: 'custom' };
  }
}

export function withActiveAiReportProvider(record: AiReportRecord, provider: AiReportProvider): AiReportRecord {
  if (!record[provider]) throw new Error('Save settings for this AI report provider first.');
  return record.activeProvider === provider ? record : { ...record, activeProvider: provider };
}

export function withoutAiReportConfig(record: AiReportRecord, provider: AiReportProvider): AiReportRecord {
  if (!record[provider]) return record;
  return { ...record, [provider]: null, activeProvider: record.activeProvider === provider ? null : record.activeProvider };
}
