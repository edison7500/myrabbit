import { fetch } from 'expo/fetch';
import { isJsonRecord, parseChatCompletion } from '@/api/ai/chat-completion';
import type { AiReportMessage } from '@/api/ai/messages';
import { getAiReportOutputTokenLimit } from '@/storage/ai-report-options';
import { normalizeCustomAIConfig, type CustomAIConfig } from '@/storage/custom-ai-config';

const CHAT_COMPLETIONS_PATH = '/chat/completions';
const DEEPSEEK_ORIGIN = 'https://api.deepseek.com';
const VALIDATION_TIMEOUT_MS = 30_000;
const REPORT_TIMEOUT_MS = 120_000;
const VALIDATION_TOKEN_LIMIT = 256;

const errorMessages = {
  unauthorized: 'The AI provider rejected this API key. Check your credentials.',
  'payment-required': 'The AI provider could not cover this request. Check your credits and API key limit.',
  forbidden: 'The AI provider denied this request. Check your account permissions and model access.',
  'not-found': 'The AI provider could not find the endpoint or model. Check the API URL and model ID.',
  'rate-limited': 'The AI provider is rate limiting requests. Try again later.',
  server: 'The AI provider could not complete the request. Try again later.',
  unreachable: 'Could not reach the AI provider. Check the API URL and your network.',
  timeout: 'The AI provider took too long to respond. Try again.',
  unexpected: 'The AI provider returned an unexpected response. Try again.',
  'non-json': 'The AI provider returned a response that could not be read as JSON. Check the API URL.',
  'invalid-request': 'The AI provider rejected this request. Check the API URL and model ID.',
  'invalid-report': 'The AI provider returned an invalid chat completion. Check the API URL and model ID.',
  'empty-report': 'The model returned an empty report. Try again or choose another model.',
  'incomplete-report': 'The model reached the report length limit. Try again or choose another model.',
  'content-filtered': 'The model could not return a report for this request.',
};

type CustomAIErrorCode = keyof typeof errorMessages;

export class CustomAIError extends Error {
  constructor(public readonly code: CustomAIErrorCode, public readonly httpStatus?: number) {
    super(errorMessages[code]);
    this.name = 'CustomAIError';
  }
}

function statusErrorCode(status: number): CustomAIErrorCode {
  switch (status) {
    case 400:
    case 422: return 'invalid-request';
    case 401: return 'unauthorized';
    case 402: return 'payment-required';
    case 403: return 'forbidden';
    case 404: return 'not-found';
    case 408: return 'timeout';
    case 429: return 'rate-limited';
    default: return status >= 500 ? 'server' : 'unexpected';
  }
}

async function unsupportedParameter(response: Pick<Response, 'json'>): Promise<unknown> {
  const data: unknown = await response.json().catch(() => undefined);
  if (!isJsonRecord(data) || !isJsonRecord(data.error)) return undefined;
  if (data.error.code === 'unsupported_parameter' || data.error.code === 'unknown_parameter') return data.error.param;
}

async function requestCustomCompletion(
  config: CustomAIConfig,
  messages: readonly AiReportMessage[],
  signal: AbortSignal,
  timeoutMs: number,
  tokenLimit: number,
  thinking: boolean,
): Promise<string> {
  const { baseUrl, apiKey, model } = normalizeCustomAIConfig(config);
  const endpoint = new URL(baseUrl);
  const url = endpoint.pathname.endsWith(CHAT_COMPLETIONS_PATH) ? baseUrl : `${baseUrl}${CHAT_COMPLETIONS_PATH}`;
  const deepSeek = endpoint.origin === DEEPSEEK_ORIGIN;
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort);
  const timeout = setTimeout(abort, timeoutMs);
  let httpStatus: number | undefined;
  try {
    const headers: Record<string, string> = { Accept: 'application/json', 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    let limitParameter: 'max_tokens' | 'max_completion_tokens' = 'max_tokens';
    let reasoningEffort: 'low' | 'none' | undefined = thinking ? 'low' : 'none';
    for (;;) {
      if (signal.aborted || controller.signal.aborted) throw new Error('Cancelled');
      const thinkingOptions = deepSeek ? { thinking: { type: thinking ? 'enabled' : 'disabled' } } :
        { reasoning_effort: reasoningEffort };
      httpStatus = undefined;
      const response = await fetch(url, {
        method: 'POST',
        headers,
        credentials: 'omit',
        redirect: 'error',
        signal: controller.signal,
        body: JSON.stringify({ model, messages, stream: false, [limitParameter]: tokenLimit, ...thinkingOptions }),
      });
      httpStatus = response.status;
      if (controller.signal.aborted) throw new Error('Cancelled');
      if (!response.ok) {
        const canOmitReasoning = !deepSeek && reasoningEffort === 'none';
        if ((httpStatus === 400 || httpStatus === 422) && (limitParameter === 'max_tokens' || canOmitReasoning)) {
          const parameter = await unsupportedParameter(response);
          if (parameter === 'max_tokens' && limitParameter === 'max_tokens') {
            limitParameter = 'max_completion_tokens';
            continue;
          }
          if (parameter === 'reasoning_effort' && canOmitReasoning) {
            reasoningEffort = undefined;
            continue;
          }
        }
        if (!response.bodyUsed) void response.body?.cancel().catch(() => {});
        throw new CustomAIError(statusErrorCode(httpStatus), httpStatus);
      }

      let data: unknown;
      try {
        data = await response.json();
      } catch {
        throw new CustomAIError('non-json', httpStatus);
      }
      if (controller.signal.aborted) throw new Error('Cancelled');
      const result = parseChatCompletion(data);
      if ('error' in result) throw new CustomAIError(result.error, httpStatus);
      return result.content;
    }
  } catch (error) {
    if (signal.aborted) throw Object.assign(new Error('Cancelled'), { name: 'AbortError' });
    if (controller.signal.aborted) throw new CustomAIError('timeout', httpStatus);
    if (error instanceof CustomAIError) throw error;
    throw new CustomAIError('unreachable', httpStatus);
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener('abort', abort);
  }
}

export async function testCustomConnection(config: CustomAIConfig, signal: AbortSignal): Promise<void> {
  await requestCustomCompletion(config, [
    { role: 'system', content: 'You are responding to a connection test.' },
    { role: 'user', content: 'Reply with OK.' },
  ], signal, VALIDATION_TIMEOUT_MS, VALIDATION_TOKEN_LIMIT, false);
}

export function generateCustomReport(
  config: CustomAIConfig,
  messages: readonly AiReportMessage[],
  signal: AbortSignal,
): Promise<string> {
  const tokenLimit = getAiReportOutputTokenLimit(config.outputTokenLimit);
  return requestCustomCompletion(config, messages, signal, REPORT_TIMEOUT_MS, tokenLimit, config.thinking === true);
}
