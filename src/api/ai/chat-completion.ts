export type ChatCompletionErrorCode = 'server' | 'invalid-report' | 'empty-report' | 'incomplete-report' | 'content-filtered';

export function isJsonRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function parseChatCompletion(completion: unknown): { content: string } | { error: ChatCompletionErrorCode } {
  if (!isJsonRecord(completion)) return { error: 'invalid-report' };
  if (completion.error != null) return { error: 'server' };
  const choice: unknown = Array.isArray(completion.choices) ? completion.choices[0] : undefined;
  if (!isJsonRecord(choice)) return { error: 'invalid-report' };
  if (choice.error != null || choice.finish_reason === 'error') return { error: 'server' };
  if (choice.finish_reason === 'length') return { error: 'incomplete-report' };
  if (choice.finish_reason === 'content_filter') return { error: 'content-filtered' };
  if (choice.finish_reason !== 'stop' || !isJsonRecord(choice.message) || choice.message.role !== 'assistant') {
    return { error: 'invalid-report' };
  }
  const content = choice.message.content;
  if (content !== null && typeof content !== 'string') return { error: 'invalid-report' };
  const text = content?.trim();
  return text ? { content: text } : { error: 'empty-report' };
}
