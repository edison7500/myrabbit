import * as SecureStore from 'expo-secure-store';
import { CLOUD_URL, createConnectionId, normalizeServerUrl, type ConnectionConfig, type SavedConnection } from './connection-config';
export { CLOUD_URL, normalizeServerUrl, type ConnectionConfig, type HostingMode } from './connection-config';
const STORAGE_KEY = 'myrabbit.connection.v1';
let pendingMutation = Promise.resolve();

async function readConnection(): Promise<SavedConnection | null> {
  const value = await SecureStore.getItemAsync(STORAGE_KEY);
  if (!value) return null;
  const config: unknown = JSON.parse(value);
  if (!config || typeof config !== 'object' || !('mode' in config) || (config.mode !== 'cloud' && config.mode !== 'self-host') ||
      !('baseUrl' in config) || typeof config.baseUrl !== 'string' || !('apiKey' in config) || typeof config.apiKey !== 'string') {
    throw new Error('Invalid saved connection.');
  }
  const connectionId = 'connectionId' in config && typeof config.connectionId === 'string' && /^(?:legacy-)?[0-9a-f]{32}$/.test(config.connectionId) ?
    config.connectionId : null;
  return { mode: config.mode, baseUrl: config.mode === 'cloud' ? CLOUD_URL : normalizeServerUrl(config.baseUrl), apiKey: config.apiKey, connectionId };
}

function queueMutation<T>(mutate: () => Promise<T>): Promise<T> {
  const mutation = pendingMutation.then(mutate);
  pendingMutation = mutation.then(() => {}, () => {});
  return mutation;
}

export async function loadConnection(): Promise<SavedConnection | null> {
  await pendingMutation;
  const config = await readConnection();
  if (!config || config.connectionId) return config;

  return queueMutation(async () => {
    // The connection could have been replaced or removed since the optimistic read.
    const current = await readConnection();
    if (!current || current.connectionId) return current;
    const migrated = { ...current, connectionId: `legacy-${createConnectionId()}` };
    try {
      await SecureStore.setItemAsync(STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    } catch {
      // The legacy credentials are still usable. The next read can retry the migration.
      return current;
    }
  });
}

export async function saveConnection(config: ConnectionConfig): Promise<void> {
  const value = JSON.stringify({ ...config, connectionId: createConnectionId() });
  await queueMutation(() => SecureStore.setItemAsync(STORAGE_KEY, value));
}

export async function clearConnection(): Promise<void> {
  await queueMutation(() => SecureStore.deleteItemAsync(STORAGE_KEY));
}
