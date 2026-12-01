import { fetch } from 'expo/fetch';
import type { AiReportMessage } from '@/api/ai/messages';
import { normalizeOpenRouterConfig, normalizeOpenRouterKey, type OpenRouterConfig } from '@/storage/ai-report-config';

const API_URL = 'https://openrouter.ai/api/v1';
const VALIDATION_TIMEOUT_MS = 10_000;
const REPORT_TIMEOUT_MS = 120_000;
const REPORT_TOKEN_LIMIT = 512;

type OpenRouterPath = '/key' | '/models' | '/chat/completions';

const errorMessages = {
  unauthorized: 'OpenRouter rejected this API key. Check the key at openrouter.ai/settings/keys.',
  'management-key': 'Use a standard OpenRouter API key from openrouter.ai/settings/keys to generate reports.',
  'payment-required': 'OpenRouter could not cover this request. Check your credits and API key limit.',
  forbidden: 'OpenRouter denied this request. Check your account permissions and model access.',
  'model-unavailable': 'The selected model has no available OpenRouter endpoint. Choose another model in Settings.',
  'rate-limited': 'OpenRouter is rate limiting requests. Try again later.',
  server: 'OpenRouter or its model provider could not complete the request. Try again later.',
  unreachable: 'Could not reach OpenRouter. Check your network and try again.',
  timeout: 'OpenRouter took too long to respond. Try again.',
  unexpected: 'OpenRouter returned an unexpected response. Try again.',
  'non-json': 'OpenRouter returned a response that could not be read as JSON. Try again.',
  'invalid-request': 'OpenRouter rejected this request. Check the selected model and try again.',
  'invalid-report': 'OpenRouter returned an invalid chat completion. Try again or choose another model.',
  'empty-report': 'The model returned an empty report. Try again or choose another model.',
  'incomplete-report': 'The model reached the report length limit. Try again or choose another model.',
  'content-filtered': 'The model could not return a report for this request.',
};

type OpenRouterErrorCode = keyof typeof errorMessages;

export class OpenRouterError extends Error {
  constructor(public readonly code: OpenRouterErrorCode, public readonly httpStatus?: number) {
    super(errorMessages[code]);
    this.name = 'OpenRouterError';
  }
}

function statusErrorCode(status: number, path: OpenRouterPath): OpenRouterErrorCode {
  switch (status) {
    case 400:
    case 422: return 'invalid-request';
    case 401: return 'unauthorized';
    case 402: return 'payment-required';
    case 403: return 'forbidden';
    case 404: return path === '/chat/completions' ? 'model-unavailable' : 'unexpected';
    case 408: return 'timeout';
    case 429: return 'rate-limited';
    default: return status >= 500 ? 'server' : 'unexpected';
  }
}

async function requestOpenRouter(
  path: OpenRouterPath,
  apiKey: string,
  signal: AbortSignal,
  body?: string,
): Promise<{ data: unknown; httpStatus: number }> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort);
  const timeout = setTimeout(abort, path === '/chat/completions' ? REPORT_TIMEOUT_MS : VALIDATION_TIMEOUT_MS);
  let httpStatus: number | undefined;
  try {
    if (signal.aborted) throw new Error('Cancelled');
    const headers: Record<string, string> = { Accept: 'application/json', Authorization: `Bearer ${apiKey}` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${API_URL}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      credentials: 'omit',
      redirect: 'error',
      headers,
      signal: controller.signal,
      body,
    });
    httpStatus = response.status;
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      throw new OpenRouterError(statusErrorCode(httpStatus, path), httpStatus);
    }

    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new OpenRouterError('non-json', httpStatus);
    }
    if (controller.signal.aborted) throw new Error('Cancelled');
    return { data, httpStatus };
  } catch (error) {
    if (signal.aborted) throw Object.assign(new Error('Cancelled'), { name: 'AbortError' });
    if (controller.signal.aborted) throw new OpenRouterError('timeout', httpStatus);
    if (error instanceof OpenRouterError) throw error;
    throw new OpenRouterError('unreachable', httpStatus);
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function modelOrder(id: string): number {
  if (id === 'openrouter/free') return 0;
  return id.endsWith(':free') ? 1 : 2;
}

export async function listOpenRouterModels(apiKey: string, signal: AbortSignal): Promise<string[]> {
  const key = normalizeOpenRouterKey(apiKey);
  const { data: currentKey, httpStatus: keyStatus } = await requestOpenRouter('/key', key, signal);
  if (!isRecord(currentKey) || !isRecord(currentKey.data) ||
    typeof currentKey.data.label !== 'string' || !currentKey.data.label.trim()) {
    throw new OpenRouterError('unexpected', keyStatus);
  }
  if (currentKey.data.is_management_key === true || currentKey.data.is_provisioning_key === true) {
    throw new OpenRouterError('management-key', keyStatus);
  }

  const { data: catalog, httpStatus } = await requestOpenRouter('/models', key, signal);
  if (!isRecord(catalog) || !Array.isArray(catalog.data)) throw new OpenRouterError('unexpected', httpStatus);

  const ids = new Set<string>();
  for (const model of catalog.data) {
    if (!isRecord(model) || typeof model.id !== 'string' || !model.id.trim() || !isRecord(model.architecture)) continue;
    const { input_modalities: inputs, output_modalities: outputs } = model.architecture;
    if (!Array.isArray(inputs) || !inputs.includes('text') || !Array.isArray(outputs) || !outputs.includes('text')) continue;
    if (Array.isArray(model.endpoints) && !model.endpoints.includes('/api/v1/chat/completions')) continue;
    ids.add(model.id.trim());
  }
  return [...ids].sort((first, second) => modelOrder(first) - modelOrder(second) || first.localeCompare(second));
}

export async function generateOpenRouterReport(
  config: OpenRouterConfig,
  messages: readonly AiReportMessage[],
  signal: AbortSignal,
): Promise<string> {
  const { model, apiKey } = normalizeOpenRouterConfig(config);
  const { data: completion, httpStatus } = await requestOpenRouter('/chat/completions', apiKey, signal, JSON.stringify({
    model,
    messages,
    stream: false,
    max_completion_tokens: REPORT_TOKEN_LIMIT,
  }));
  if (!isRecord(completion)) throw new OpenRouterError('invalid-report', httpStatus);
  if (completion.error != null) throw new OpenRouterError('server', httpStatus);
  const choice: unknown = Array.isArray(completion.choices) ? completion.choices[0] : undefined;
  if (!isRecord(choice)) throw new OpenRouterError('invalid-report', httpStatus);
  if (choice.error != null || choice.finish_reason === 'error') throw new OpenRouterError('server', httpStatus);
  if (choice.finish_reason === 'length') throw new OpenRouterError('incomplete-report', httpStatus);
  if (choice.finish_reason === 'content_filter') throw new OpenRouterError('content-filtered', httpStatus);
  if (choice.finish_reason !== 'stop' || !isRecord(choice.message) || choice.message.role !== 'assistant') {
    throw new OpenRouterError('invalid-report', httpStatus);
  }
  const content = choice.message.content;
  if (content !== null && typeof content !== 'string') throw new OpenRouterError('invalid-report', httpStatus);
  const report = content?.trim();
  if (!report) throw new OpenRouterError('empty-report', httpStatus);
  return report;
}
