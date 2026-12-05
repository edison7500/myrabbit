import { fetch } from 'expo/fetch';
import type { AiReportMessage } from '@/api/ai/messages';
import { getAiReportOutputTokenLimit } from '@/storage/ai-report-options';
import {
  isOllamaCloudUrl,
  normalizeOllamaConfig,
  normalizeOllamaConnection,
  OLLAMA_CLOUD_ORIGIN,
  type OllamaConfig,
} from '@/storage/ollama-config';

type OllamaConnection = Pick<OllamaConfig, 'baseUrl' | 'apiKey'>;
type OllamaPath = '/api/balance' | '/api/tags' | '/api/chat';

const MODEL_LIST_TIMEOUT_MS = 10_000;
const REPORT_TIMEOUT_MS = 120_000;

const errorMessages = {
  'cloud-key-required': 'Enter an Ollama Cloud API key from ollama.com/settings/keys.',
  'cloud-payment-required': 'Ollama Cloud requires payment for this request. Check your usage credits and billing settings.',
  'cloud-unauthorized': 'Ollama Cloud rejected this API key. Check the key at ollama.com/settings/keys and paste only the key.',
  'cloud-verification': 'Could not verify the Ollama Cloud API key. Try again.',
  'cloud-web-unavailable': 'Ollama Cloud does not allow browser requests. Use the native app or a self-hosted Ollama server with CORS enabled.',
  unauthorized: 'Ollama rejected the request. Check your API key or server authentication.',
  forbidden: 'The server denied access to Ollama. Check its access permissions.',
  'endpoint-not-found': 'The Ollama model list was not found. Check the server URL.',
  'model-not-found': 'The selected model could not be found. Refresh the model list in Settings.',
  'rate-limited': 'Ollama is rate limiting requests. Try again shortly.',
  server: 'Ollama could not complete the request. Try again shortly.',
  unreachable: 'Could not reach Ollama. Check the server URL and your network.',
  timeout: 'Ollama took too long to respond. Try again.',
  unexpected: 'Ollama returned an unexpected response. Check the server and model.',
  'non-json': 'Ollama returned a response that could not be read as JSON. Check the server URL and try again.',
  'invalid-report': 'Ollama returned JSON in an unexpected chat response format. Check the server and model.',
  'empty-report': 'The model returned an empty report. Try again or choose another model.',
  'incomplete-report': 'The model reached the report length limit. Try again or choose another model.',
  'unfinished-report': 'Ollama did not finish generating the report. Try again.',
  'invalid-request': 'Ollama rejected this request. Check the server and try a chat model.',
};

type OllamaErrorCode = keyof typeof errorMessages;

export class OllamaError extends Error {
  constructor(public readonly code: OllamaErrorCode, public readonly httpStatus?: number) {
    super(errorMessages[code]);
    this.name = 'OllamaError';
  }
}

function statusErrorCode(status: number, path: OllamaPath, cloud: boolean): OllamaErrorCode {
  switch (status) {
    case 400: return 'invalid-request';
    case 401: return cloud ? 'cloud-unauthorized' : 'unauthorized';
    case 402: return cloud ? 'cloud-payment-required' : 'unexpected';
    case 403: return 'forbidden';
    case 404:
      if (path === '/api/balance') return 'cloud-verification';
      return path === '/api/chat' ? 'model-not-found' : 'endpoint-not-found';
    case 429: return 'rate-limited';
    default: return status >= 500 ? 'server' : 'unexpected';
  }
}

async function requestOllama(
  { baseUrl, apiKey }: OllamaConnection,
  path: OllamaPath,
  signal: AbortSignal,
  timeoutMs: number,
  body?: string,
): Promise<{ data: unknown; httpStatus: number }> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort);
  const timeout = setTimeout(abort, timeoutMs);
  let httpStatus: number | undefined;
  try {
    if (signal.aborted) throw new Error('Cancelled');
    const cloud = isOllamaCloudUrl(baseUrl);
    if (cloud && process.env.EXPO_OS === 'web') throw new OllamaError('cloud-web-unavailable');
    if (cloud && !apiKey) throw new OllamaError('cloud-key-required');
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${baseUrl}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers,
      credentials: 'omit',
      redirect: 'error',
      signal: controller.signal,
      body,
    });
    httpStatus = response.status;
    if (!response.ok) {
      void response.body?.cancel().catch(() => {});
      throw new OllamaError(statusErrorCode(httpStatus, path, cloud), httpStatus);
    }
    try {
      const data: unknown = await response.json();
      if (controller.signal.aborted) throw new Error('Cancelled');
      return { data, httpStatus };
    } catch {
      throw new OllamaError(path === '/api/balance' ? 'cloud-verification' : 'non-json', httpStatus);
    }
  } catch (error) {
    if (signal.aborted) throw Object.assign(new Error('Cancelled'), { name: 'AbortError' });
    if (controller.signal.aborted) throw new OllamaError('timeout', httpStatus);
    if (error instanceof OllamaError) throw error;
    throw new OllamaError('unreachable', httpStatus);
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export async function listOllamaModels(connection: OllamaConnection, signal: AbortSignal): Promise<string[]> {
  const normalized = normalizeOllamaConnection(connection);
  if (isOllamaCloudUrl(normalized.baseUrl)) {
    // Cloud's public tags endpoint can succeed even when the API key is invalid.
    const { data: balance, httpStatus } = await requestOllama(
      { ...normalized, baseUrl: OLLAMA_CLOUD_ORIGIN }, '/api/balance', signal, MODEL_LIST_TIMEOUT_MS,
    );
    if (!isRecord(balance) || !isRecord(balance.included) || !isRecord(balance.purchased)) {
      throw new OllamaError('cloud-verification', httpStatus);
    }
  }

  const { data: result, httpStatus } = await requestOllama(normalized, '/api/tags', signal, MODEL_LIST_TIMEOUT_MS);
  if (!isRecord(result) || !Array.isArray(result.models)) throw new OllamaError('unexpected', httpStatus);

  const models = new Set<string>();
  for (const entry of result.models) {
    if (!isRecord(entry)) throw new OllamaError('unexpected', httpStatus);
    const name = (typeof entry.model === 'string' && entry.model.trim()) ||
      (typeof entry.name === 'string' && entry.name.trim());
    if (!name) throw new OllamaError('unexpected', httpStatus);
    models.add(name);
  }
  return [...models];
}

export async function generateOllamaReport(
  config: OllamaConfig,
  messages: readonly AiReportMessage[],
  signal: AbortSignal,
): Promise<string> {
  const connection = normalizeOllamaConfig(config);
  const { data: result, httpStatus } = await requestOllama(connection, '/api/chat', signal, REPORT_TIMEOUT_MS, JSON.stringify({
    model: connection.model,
    messages,
    stream: false,
    think: connection.thinking === true,
    options: { num_predict: getAiReportOutputTokenLimit(connection.outputTokenLimit) },
  }));
  if (!isRecord(result) || typeof result.done !== 'boolean' || !isRecord(result.message) ||
      result.message.role !== 'assistant' || typeof result.message.content !== 'string') {
    throw new OllamaError('invalid-report', httpStatus);
  }
  if (!result.done) throw new OllamaError('unfinished-report', httpStatus);
  if (result.done_reason === 'length') throw new OllamaError('incomplete-report', httpStatus);
  const report = result.message.content.trim();
  if (!report) throw new OllamaError('empty-report', httpStatus);
  return report;
}
