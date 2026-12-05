export const DEFAULT_AI_REPORT_OUTPUT_TOKEN_LIMIT = 1_024;

export type AiReportGenerationOptions = { thinking?: boolean; outputTokenLimit?: number };

export function isAiReportOutputTokenLimit(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export function getAiReportOutputTokenLimit(value: unknown): number {
  return isAiReportOutputTokenLimit(value) ? value : DEFAULT_AI_REPORT_OUTPUT_TOKEN_LIMIT;
}

export function normalizeAiReportGenerationOptions({ thinking, outputTokenLimit }: {
  thinking?: unknown;
  outputTokenLimit?: unknown;
}): AiReportGenerationOptions {
  const limit = getAiReportOutputTokenLimit(outputTokenLimit);
  return {
    ...(thinking === true ? { thinking: true } : {}),
    ...(limit !== DEFAULT_AI_REPORT_OUTPUT_TOKEN_LIMIT ? { outputTokenLimit: limit } : {}),
  };
}
