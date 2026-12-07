// Browser previews keep credentials in memory only, never in browser storage.
import { connectionProfile, createConnectionId, type ConnectionConfig, type ConnectionProfiles, type SavedConnection } from './connection-config';

export { CLOUD_URL, normalizeServerUrl, type ConnectionConfig, type ConnectionProfile, type ConnectionProfiles, type HostingMode } from './connection-config';

let connections: SavedConnection[] = [];
let activeConnectionId: string | null = null;

function profiles(): ConnectionProfiles {
  return {
    connections: connections.map(({ mode, baseUrl, connectionId }) => ({ mode, baseUrl, connectionId })),
    activeConnectionId,
    legacyConnectionId: null,
  };
}

export async function loadConnections(): Promise<ConnectionProfiles> {
  return profiles();
}

export async function loadConnection(connectionId?: string): Promise<SavedConnection | null> {
  const saved = connections.find(entry => entry.connectionId === (connectionId ?? activeConnectionId));
  return saved ? { ...saved } : null;
}

export async function saveConnection(config: ConnectionConfig, replaceId?: string): Promise<ConnectionProfiles> {
  const replaced = connections.find(({ connectionId }) => connectionId === replaceId);
  if (replaceId !== undefined && !replaced) throw new Error('This saved connection is no longer available.');
  const saved = { ...connectionProfile(config, createConnectionId()), apiKey: config.apiKey };
  if (connections.some(({ connectionId }) => connectionId === saved.connectionId)) {
    throw new Error('Could not allocate a connection ID. Please try again.');
  }
  connections = replaced ? connections.map(entry => entry === replaced ? saved : entry) : [...connections, saved];
  activeConnectionId = saved.connectionId;
  return profiles();
}

export async function activateConnection(connectionId: string): Promise<ConnectionProfiles> {
  if (!connections.some(entry => entry.connectionId === connectionId)) throw new Error('This saved connection is no longer available.');
  activeConnectionId = connectionId;
  return profiles();
}

export async function clearConnection(connectionId?: string): Promise<ConnectionProfiles> {
  const id = connectionId ?? activeConnectionId;
  connections = connections.filter(entry => entry.connectionId !== id);
  if (activeConnectionId === id) activeConnectionId = null;
  return profiles();
}
