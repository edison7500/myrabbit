import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import {
  connectionProfile, createConnectionId, type ConnectionConfig, type ConnectionProfiles, type SavedConnection,
} from './connection-config';

export { CLOUD_URL, normalizeServerUrl, type ConnectionConfig, type ConnectionProfile, type ConnectionProfiles, type HostingMode } from './connection-config';

const indexKey = 'myrabbit.connections.v2';
const legacyKey = 'myrabbit.connection.v1';
const credentialPrefix = 'myrabbit.connection.';
const connectionIdPattern = /^(?:legacy-)?[0-9a-f]{32}$/;
const emptyIndex: ConnectionIndex = { connections: [], activeConnectionId: null, legacyConnectionId: null, retiredKeys: [] };

type ConnectionIndex = ConnectionProfiles & { retiredKeys: string[] };

let pendingOperation = Promise.resolve();

function serial<T>(operation: () => Promise<T>): Promise<T> {
  const result = pendingOperation.then(operation);
  pendingOperation = result.then(() => {}, () => {});
  return result;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isConnectionId(value: unknown): value is string {
  return typeof value === 'string' && connectionIdPattern.test(value);
}

function isCredentialKey(value: unknown): value is string {
  return value === legacyKey || (typeof value === 'string'
    && value.startsWith(credentialPrefix) && isConnectionId(value.slice(credentialPrefix.length)));
}

function parseAddress(value: unknown): Pick<ConnectionConfig, 'mode' | 'baseUrl'> {
  if (!isRecord(value) || (value.mode !== 'cloud' && value.mode !== 'self-host') || typeof value.baseUrl !== 'string') {
    throw new Error('Invalid saved connection.');
  }
  return { mode: value.mode, baseUrl: value.baseUrl };
}

function parseCredential(value: string): ConnectionConfig & { connectionId: string | null } {
  let record: unknown;
  try {
    record = JSON.parse(value);
  } catch {
    throw new Error('Invalid saved connection.');
  }
  if (!isRecord(record) || typeof record.apiKey !== 'string') throw new Error('Invalid saved connection.');
  return { ...parseAddress(record), apiKey: record.apiKey, connectionId: isConnectionId(record.connectionId) ? record.connectionId : null };
}

function credentialKey(index: ConnectionIndex, connectionId: string): string {
  return index.legacyConnectionId === connectionId ? legacyKey : credentialPrefix + connectionId;
}

function parseIndex(raw: string): ConnectionIndex {
  const record: unknown = JSON.parse(raw);
  if (!isRecord(record) || !Array.isArray(record.connections) || !Array.isArray(record.retiredKeys)
    || !record.retiredKeys.every(isCredentialKey)) {
    throw new Error('Invalid saved connections.');
  }
  const connections = record.connections.map((profile: unknown) => {
    if (!isRecord(profile) || !isConnectionId(profile.connectionId)) throw new Error('Invalid saved connections.');
    return connectionProfile(parseAddress(profile), profile.connectionId);
  });
  const ids = new Set(connections.map(({ connectionId }) => connectionId));
  const { activeConnectionId, legacyConnectionId } = record;
  if (ids.size !== connections.length
    || (activeConnectionId !== null && (!isConnectionId(activeConnectionId) || !ids.has(activeConnectionId)))
    || (legacyConnectionId !== null && (!isConnectionId(legacyConnectionId) || !ids.has(legacyConnectionId)))) {
    throw new Error('Invalid saved connections.');
  }
  const index = { connections, activeConnectionId, legacyConnectionId, retiredKeys: record.retiredKeys };
  if (connections.some(({ connectionId }) => index.retiredKeys.includes(credentialKey(index, connectionId)))) {
    throw new Error('Invalid saved connections.');
  }
  return index;
}

async function writeIndex(index: ConnectionIndex): Promise<void> {
  const raw = JSON.stringify(index);
  try {
    await AsyncStorage.setItem(indexKey, raw);
  } catch (error) {
    // A failed write may have reached storage before the caller received its result.
    if (await AsyncStorage.getItem(indexKey).catch(() => null) !== raw) throw error;
  }
}

async function collectRetiredKeys(index: ConnectionIndex): Promise<ConnectionIndex> {
  if (index.retiredKeys.length === 0) return index;
  const retiredKeys: string[] = [];
  for (const key of index.retiredKeys) {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      retiredKeys.push(key);
    }
  }
  if (retiredKeys.length === index.retiredKeys.length) return index;
  const cleaned = { ...index, retiredKeys };
  try {
    await writeIndex(cleaned);
    return cleaned;
  } catch {
    return index;
  }
}

async function readIndex(): Promise<ConnectionIndex> {
  const raw = await AsyncStorage.getItem(indexKey);
  if (raw !== null) return collectRetiredKeys(parseIndex(raw));
  const legacy = await SecureStore.getItemAsync(legacyKey);
  if (!legacy) return emptyIndex;

  // Keep the original secure entry until this profile is edited or removed.
  const config = parseCredential(legacy);
  const id = config.connectionId ?? `legacy-${createConnectionId()}`;
  const index = { connections: [connectionProfile(config, id)], activeConnectionId: id, legacyConnectionId: id, retiredKeys: [] };
  await writeIndex(index);
  return index;
}

function profiles({ connections, activeConnectionId, legacyConnectionId }: ConnectionIndex): ConnectionProfiles {
  return { connections, activeConnectionId, legacyConnectionId };
}

async function readCredential(index: ConnectionIndex, id: string | null): Promise<SavedConnection | null> {
  const profile = index.connections.find(({ connectionId }) => connectionId === id);
  if (!profile) return null;
  const value = await SecureStore.getItemAsync(credentialKey(index, profile.connectionId));
  if (!value) return null;
  const config = parseCredential(value);
  const verified = connectionProfile(config, profile.connectionId);
  // Keep the destination associated with its secret in secure storage.
  if (verified.baseUrl !== profile.baseUrl || verified.mode !== profile.mode) throw new Error('Invalid saved connection.');
  return { ...verified, apiKey: config.apiKey };
}

export function loadConnections(): Promise<ConnectionProfiles> {
  return serial(async () => profiles(await readIndex()));
}

export function loadConnection(connectionId?: string): Promise<SavedConnection | null> {
  return serial(async () => {
    const index = await readIndex();
    return readCredential(index, connectionId ?? index.activeConnectionId);
  });
}

export function saveConnection(config: ConnectionConfig, replaceId?: string): Promise<ConnectionProfiles> {
  const submitted = { ...config };
  return serial(async () => {
    const index = await readIndex();
    const replaced = index.connections.find(({ connectionId }) => connectionId === replaceId);
    if (replaceId !== undefined && !replaced) throw new Error('This saved connection is no longer available.');
    const profile = connectionProfile(submitted, createConnectionId());
    const id = profile.connectionId;
    const key = credentialPrefix + id;
    if (index.connections.some(({ connectionId }) => connectionId === id) || index.retiredKeys.includes(key)) {
      throw new Error('Could not allocate a connection ID. Please try again.');
    }

    // Record the staged key before writing it so cleanup can resume after interruption.
    await writeIndex({ ...index, retiredKeys: [...index.retiredKeys, key] });
    const next: ConnectionIndex = {
      connections: replaced ? index.connections.map(entry => entry === replaced ? profile : entry) : [...index.connections, profile],
      activeConnectionId: id,
      legacyConnectionId: index.legacyConnectionId === replaceId ? null : index.legacyConnectionId,
      retiredKeys: replaced ? [...index.retiredKeys, credentialKey(index, replaced.connectionId)] : index.retiredKeys,
    };
    try {
      const { mode, baseUrl } = profile;
      await SecureStore.setItemAsync(key, JSON.stringify({ mode, baseUrl, apiKey: submitted.apiKey, connectionId: id }));
      await writeIndex(next);
    } catch (error) {
      await readIndex().catch(() => {});
      throw error;
    }
    await collectRetiredKeys(next);
    return profiles(next);
  });
}

export function activateConnection(connectionId: string): Promise<ConnectionProfiles> {
  return serial(async () => {
    const index = await readIndex();
    if (!await readCredential(index, connectionId)) throw new Error('This saved connection is no longer available.');
    const next = { ...index, activeConnectionId: connectionId };
    if (index.activeConnectionId !== connectionId) await writeIndex(next);
    return profiles(next);
  });
}

export function clearConnection(connectionId?: string): Promise<ConnectionProfiles> {
  return serial(async () => {
    const index = await readIndex();
    const id = connectionId ?? index.activeConnectionId;
    if (!id || !index.connections.some(entry => entry.connectionId === id)) return profiles(index);
    const next: ConnectionIndex = {
      connections: index.connections.filter(entry => entry.connectionId !== id),
      activeConnectionId: index.activeConnectionId === id ? null : index.activeConnectionId,
      legacyConnectionId: index.legacyConnectionId === id ? null : index.legacyConnectionId,
      retiredKeys: [...index.retiredKeys, credentialKey(index, id)],
    };
    await writeIndex(next);
    await collectRetiredKeys(next);
    return profiles(next);
  });
}
