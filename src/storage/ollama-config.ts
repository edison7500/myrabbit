import { normalizeAiReportGenerationOptions, type AiReportGenerationOptions } from './ai-report-options';
import { normalizeServerUrl } from './connection-config';

export const OLLAMA_CLOUD_ORIGIN = 'https://ollama.com';
export type OllamaConfig = { baseUrl: string; model: string; apiKey: string } & AiReportGenerationOptions;

export function isOllamaCloudUrl(input: string): boolean {
  try {
    const url = new URL(input.trim());
    return url.origin === OLLAMA_CLOUD_ORIGIN && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function normalizeOllamaConnection(
  input: Pick<OllamaConfig, 'baseUrl' | 'apiKey'>,
): Pick<OllamaConfig, 'baseUrl' | 'apiKey'> {
  // URL.search and URL.hash can both be empty even when their delimiters are present.
  if (/[?#]/.test(input.baseUrl)) {
    throw new Error('Use an Ollama server URL without a query or a fragment.');
  }
  const baseUrl = normalizeServerUrl(input.baseUrl);
  const apiKey = input.apiKey.trim();
  if (apiKey && !baseUrl.startsWith('https://')) {
    throw new Error('Use HTTPS when providing an Ollama API key.');
  }
  if (/[^\x21-\x7e]/.test(apiKey)) {
    throw new Error('Enter an Ollama API key without spaces or unsupported characters.');
  }
  return { baseUrl, apiKey };
}

export function normalizeOllamaConfig(input: OllamaConfig): OllamaConfig {
  const connection = normalizeOllamaConnection(input);
  const model = input.model.trim();
  if (!model) throw new Error('Select an Ollama model.');
  return { ...connection, model, ...normalizeAiReportGenerationOptions(input) };
}
