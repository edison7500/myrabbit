import { isValidAnalyticsTimeZone } from '@/api/rybbit/analytics-context';
import { analyticsDatePresets, type AnalyticsDateRange } from '@/api/rybbit/date-range';
import type { AiReportProvider } from './ai-report-config';

export type AiReportScope = { connectionId: string; siteId: string };

export type AiReportEntry = AiReportScope & {
  scopeHash: string;
  rangePreset: AnalyticsDateRange['preset'];
  periodStartMs: number | null;
  periodEndMs: number | null;
  timeZone: string;
  snapshotAtMs: number;
  generatedAt: number;
  provider: AiReportProvider;
  modelId: string;
  promptVersion: number;
  text: string;
};

export type StoredAiReport = AiReportEntry & { id: number };

export const AI_REPORT_HISTORY_LIMIT = 3;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNonemptyString(value: unknown): value is string {
  return typeof value === 'string' && Boolean(value.trim());
}

function isTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && Number.isFinite(new Date(value).getTime());
}

function isRangePreset(value: unknown): value is AiReportEntry['rangePreset'] {
  return value === 'custom' || analyticsDatePresets.some(preset => preset === value);
}

export function isAiReportScope(value: unknown): value is AiReportScope & Record<string, unknown> {
  return isRecord(value) && isNonemptyString(value.connectionId) && isNonemptyString(value.siteId);
}

export function parseAiReportEntry(value: unknown): AiReportEntry | null {
  if (!isAiReportScope(value)) return null;
  const { connectionId, siteId, scopeHash, rangePreset, periodStartMs, periodEndMs, timeZone,
    snapshotAtMs, generatedAt, provider, modelId, promptVersion, text } = value;
  if (!isNonemptyString(scopeHash) || !isRangePreset(rangePreset) ||
      typeof timeZone !== 'string' || !isValidAnalyticsTimeZone(timeZone) ||
      !isTimestamp(snapshotAtMs) || !isTimestamp(generatedAt) || !isNonemptyString(modelId) || !isNonemptyString(text) ||
      (provider !== 'ollama' && provider !== 'openrouter') || typeof promptVersion !== 'number' ||
      !Number.isSafeInteger(promptVersion) || promptVersion < 1 ||
      (periodStartMs !== null && !isTimestamp(periodStartMs)) || (periodEndMs !== null && !isTimestamp(periodEndMs)) ||
      (periodStartMs !== null && periodEndMs !== null && periodStartMs > periodEndMs)) return null;

  return { connectionId, siteId, scopeHash, rangePreset, periodStartMs, periodEndMs, timeZone,
    snapshotAtMs, generatedAt, provider, modelId, promptVersion, text };
}

export function parseStoredAiReport(value: unknown): StoredAiReport | null {
  if (!isRecord(value) || typeof value.id !== 'number' || !Number.isSafeInteger(value.id) || value.id < 1) return null;
  const entry = parseAiReportEntry(value);
  return entry ? { ...entry, id: value.id } : null;
}
