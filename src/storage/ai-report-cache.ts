import AsyncStorage from '@react-native-async-storage/async-storage';

export type CachedAiReport = { text: string; generatedAt: number };

const storageKey = 'myrabbit.ai-report-cache.v1';
const isWeb = process.env.EXPO_OS === 'web';
let clearingStarted = false;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function parseReport(value: unknown): CachedAiReport | null {
  if (!isRecord(value)) return null;
  const { text, generatedAt } = value;
  if (typeof text !== 'string' || !text.trim() || typeof generatedAt !== 'number' ||
      generatedAt < 0 || !Number.isFinite(new Date(generatedAt).getTime())) return null;
  return { text, generatedAt };
}

export async function loadCachedAiReport(key: string): Promise<CachedAiReport | null> {
  if (isWeb || clearingStarted || !key.trim()) return null;
  const stored = await AsyncStorage.getItem(storageKey);
  if (clearingStarted || stored === null) return null;
  try {
    const cache: unknown = JSON.parse(stored);
    if (!isRecord(cache) || cache.version !== 1 || !Array.isArray(cache.reports)) return null;
    for (const value of cache.reports.slice(0, 20)) {
      if (!isRecord(value) || value.key !== key) continue;
      const report = parseReport(value);
      if (report) return report;
    }
  } catch {
    return null;
  }
  return null;
}

export async function clearCachedAiReports(): Promise<void> {
  if (isWeb) return;
  // Block legacy lookups immediately, including reads already waiting on storage.
  clearingStarted = true;
  await AsyncStorage.removeItem(storageKey);
}
