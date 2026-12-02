// Browser previews keep credentials in memory only, never in browser storage.
import { createConnectionId, type ConnectionConfig, type SavedConnection } from './connection-config';
export { CLOUD_URL, normalizeServerUrl } from './connection-config';
export type { ConnectionConfig, HostingMode } from './connection-config';

let connection: SavedConnection | null = null;
export async function loadConnection(): Promise<SavedConnection | null> {
  return connection;
}
export async function saveConnection(config: ConnectionConfig): Promise<void> {
  connection = { ...config, connectionId: createConnectionId() };
}

export async function clearConnection(): Promise<void> {
  connection = null;
}
