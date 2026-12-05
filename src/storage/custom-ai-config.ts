import { normalizeAiReportGenerationOptions, type AiReportGenerationOptions } from './ai-report-options';
import { normalizeServerUrl } from './connection-config';

export type CustomAIConfig = { baseUrl: string; apiKey: string; model: string } & AiReportGenerationOptions;

export function normalizeCustomAIConfig(input: CustomAIConfig): CustomAIConfig {
  if (/[?#]/.test(input.baseUrl)) {
    throw new Error('Use an API URL without a query or a fragment.');
  }
  const baseUrl = normalizeServerUrl(input.baseUrl);
  const apiKey = input.apiKey.trim();
  if (apiKey && !baseUrl.startsWith('https://')) {
    throw new Error('Use HTTPS when providing an API key.');
  }
  if (/[^\x21-\x7e]/.test(apiKey)) {
    throw new Error('Paste only the API key, without spaces or the Bearer prefix.');
  }
  const model = input.model.trim();
  if (!model) throw new Error('Enter a model ID.');
  return { baseUrl, apiKey, model, ...normalizeAiReportGenerationOptions(input) };
}
