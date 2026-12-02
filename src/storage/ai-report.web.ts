import { notifyAiReportConfigChanged } from './ai-report-config-changes';
import {
  emptyAiReportRecord,
  getSavedAiReportConfig,
  withActiveAiReportProvider,
  withoutAiReportConfig,
  withSavedAiReportConfig,
  type AiReportConfig,
  type AiReportProvider,
  type AiReportRecord,
} from './ai-report-config';

let record = emptyAiReportRecord;

function updateRecord(next: AiReportRecord) {
  if (next === record) return;
  record = next;
  notifyAiReportConfigChanged();
}

export async function loadAiReportConfig(provider?: AiReportProvider): Promise<AiReportConfig | null> {
  return getSavedAiReportConfig(record, provider);
}

export async function loadAiReportProviderStatus(): Promise<{ activeProvider: AiReportProvider | null }> {
  return { activeProvider: record.activeProvider };
}

export async function saveAiReportConfig(config: AiReportConfig): Promise<void> {
  updateRecord(withSavedAiReportConfig(record, config));
}

export async function activateAiReportProvider(provider: AiReportProvider): Promise<void> {
  updateRecord(withActiveAiReportProvider(record, provider));
}

export async function clearAiReportConfig(provider: AiReportProvider): Promise<void> {
  updateRecord(withoutAiReportConfig(record, provider));
}
