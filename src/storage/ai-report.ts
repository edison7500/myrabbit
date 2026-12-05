import * as SecureStore from 'expo-secure-store';
import { notifyAiReportConfigChanged } from './ai-report-config-changes';
import {
  getSavedAiReportConfig,
  parseAiReportRecord,
  withActiveAiReportProvider,
  withoutAiReportConfig,
  withSavedAiReportConfig,
  type AiReportConfig,
  type AiReportProvider,
  type AiReportRecord,
} from './ai-report-config';

const storageKey = 'myrabbit.ollama.v1';
let pendingMutation = Promise.resolve();

async function readRecord(): Promise<AiReportRecord> {
  return parseAiReportRecord(await SecureStore.getItemAsync(storageKey));
}

function updateRecord(update: (record: AiReportRecord) => AiReportRecord): Promise<void> {
  const mutation = pendingMutation.then(async () => {
    const current = await readRecord();
    const next = update(current);
    if (next === current) return;
    if (next.ollama || next.openrouter || next.custom) {
      await SecureStore.setItemAsync(storageKey, JSON.stringify(next), {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
    } else {
      await SecureStore.deleteItemAsync(storageKey);
    }
    notifyAiReportConfigChanged();
  });
  pendingMutation = mutation.catch(() => {});
  return mutation;
}

export async function loadAiReportConfig(provider?: AiReportProvider): Promise<AiReportConfig | null> {
  await pendingMutation;
  return getSavedAiReportConfig(await readRecord(), provider);
}

export async function loadAiReportProviderStatus(): Promise<{ activeProvider: AiReportProvider | null }> {
  await pendingMutation;
  const { activeProvider } = await readRecord();
  return { activeProvider };
}

export function saveAiReportConfig(config: AiReportConfig): Promise<void> {
  const submitted = { ...config };
  return updateRecord(record => withSavedAiReportConfig(record, submitted));
}

export function activateAiReportProvider(provider: AiReportProvider): Promise<void> {
  return updateRecord(record => withActiveAiReportProvider(record, provider));
}

export function clearAiReportConfig(provider: AiReportProvider): Promise<void> {
  return updateRecord(record => withoutAiReportConfig(record, provider));
}
