import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { Site } from '@/api/rybbit/client';
import type { ConnectionProfile } from './connection-config';
import { siteSnapshots, type SiteCatalog } from './site-catalog-types';

export type { SiteCatalog } from './site-catalog-types';

const databaseName = 'myrabbit.sites.db';
const databaseVersion = 2;
const legacySelectionKey = 'myrabbit.selected-site.v1';

const createSchema = `
  CREATE TABLE site_catalogs (
    connection_id TEXT PRIMARY KEY NOT NULL,
    last_synced_at_ms INTEGER
  );
  CREATE TABLE sites (
    connection_id TEXT NOT NULL REFERENCES site_catalogs(connection_id) ON DELETE CASCADE,
    site_id TEXT NOT NULL,
    name TEXT NOT NULL,
    domain TEXT NOT NULL,
    organization_name TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    PRIMARY KEY (connection_id, site_id)
  );
  CREATE TABLE selected_sites (
    connection_id TEXT PRIMARY KEY NOT NULL,
    site_id TEXT NOT NULL,
    FOREIGN KEY (connection_id, site_id) REFERENCES sites(connection_id, site_id) ON DELETE CASCADE
  );
`;
const addCatalog = 'INSERT INTO site_catalogs (connection_id) VALUES (?) ON CONFLICT (connection_id) DO NOTHING';
const selectSites = `
  SELECT site_id AS id, name, domain, organization_name AS organization
  FROM sites WHERE connection_id = ? ORDER BY sort_order
`;
const selectCurrentSite = `
  SELECT s.site_id AS id, s.name, s.domain, s.organization_name AS organization
  FROM selected_sites AS chosen
  JOIN sites AS s ON s.connection_id = chosen.connection_id AND s.site_id = chosen.site_id
  WHERE chosen.connection_id = ?
`;
const upsertSites = `
  INSERT INTO sites (connection_id, site_id, name, domain, organization_name, sort_order)
  SELECT ?, value ->> '$.id', value ->> '$.name', value ->> '$.domain', value ->> '$.organization', key
  FROM json_each(?) WHERE type = 'object'
  ON CONFLICT (connection_id, site_id) DO UPDATE SET
    name = excluded.name, domain = excluded.domain,
    organization_name = excluded.organization_name, sort_order = excluded.sort_order
  WHERE (sites.name, sites.domain, sites.organization_name, sites.sort_order)
    IS NOT (excluded.name, excluded.domain, excluded.organization_name, excluded.sort_order)
`;
const pruneSites = `
  DELETE FROM sites WHERE connection_id = ?
  AND site_id NOT IN (SELECT value ->> '$.id' FROM json_each(?))
`;
const selectSite = `
  INSERT INTO selected_sites (connection_id, site_id) VALUES (?, ?)
  ON CONFLICT (connection_id) DO UPDATE SET site_id = excluded.site_id
`;

let databasePromise: Promise<SQLiteDatabase> | undefined;
let pendingOperation = Promise.resolve();

async function openDatabase(): Promise<SQLiteDatabase> {
  const { openDatabaseAsync } = await import('expo-sqlite');
  const database = await openDatabaseAsync(databaseName, { useNewConnection: true });
  try {
    await database.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    await database.withTransactionAsync(async () => {
      const version = await database.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
      if (version?.user_version === databaseVersion) return;
      if (version?.user_version === 0) {
        await database.execAsync(createSchema);
      } else if (version?.user_version === 1) {
        // Both column layouts were previously stamped as version 1.
        const catalogColumns = await database.getAllAsync<{ name: string }>('PRAGMA table_info(site_catalogs)');
        if (!catalogColumns.some(({ name }) => name === 'connection_id')) {
          await database.execAsync('ALTER TABLE site_catalogs RENAME COLUMN id TO connection_id');
        }
        const siteColumns = await database.getAllAsync<{ name: string }>('PRAGMA table_info(sites)');
        if (!siteColumns.some(({ name }) => name === 'organization_name')) {
          await database.execAsync('ALTER TABLE sites RENAME COLUMN organization TO organization_name');
        }
      } else {
        throw new Error('Unsupported site catalog database version.');
      }
      await database.execAsync(`PRAGMA user_version = ${databaseVersion}`);
    });
    return database;
  } catch (error) {
    await database.closeAsync().catch(() => {});
    throw error;
  }
}

function getDatabase(): Promise<SQLiteDatabase> {
  databasePromise ??= openDatabase().catch(error => {
    databasePromise = undefined;
    throw error;
  });
  return databasePromise;
}

function withDatabase<T>(operation: (database: SQLiteDatabase) => Promise<T>): Promise<T> {
  // Keep this transaction's work on the dedicated handle with foreign keys enabled.
  const result = pendingOperation.then(async () => operation(await getDatabase()));
  pendingOperation = result.then(() => {}, () => {});
  return result;
}

export function loadSiteCatalog(connectionId: string): Promise<SiteCatalog> {
  return withDatabase(async database => {
    const catalog = await database.getFirstAsync<{ lastSyncedAtMs: number | null }>(
      'SELECT last_synced_at_ms AS lastSyncedAtMs FROM site_catalogs WHERE connection_id = ?', connectionId,
    );
    const sites = catalog ? await database.getAllAsync<Site>(selectSites, connectionId) : [];
    return { sites, lastSyncedAtMs: catalog?.lastSyncedAtMs ?? null };
  });
}

export function replaceSiteCatalog(connectionId: string, sites: readonly Site[]): Promise<void> {
  const snapshot = JSON.stringify(siteSnapshots(sites));
  return withDatabase(database => database.withTransactionAsync(async () => {
    await database.runAsync(addCatalog, connectionId);
    await database.runAsync(upsertSites, connectionId, snapshot);
    await database.runAsync(pruneSites, connectionId, snapshot);
    await database.runAsync('UPDATE site_catalogs SET last_synced_at_ms = ? WHERE connection_id = ?', Date.now(), connectionId);
  }));
}

export function saveSelectedSite(connectionId: string, site: Site): Promise<void> {
  const { id } = site;
  return withDatabase(async database => {
    await database.runAsync(selectSite, connectionId, id);
  });
}

export function loadSelectedSite(connectionId: string): Promise<Site | null> {
  return withDatabase(database => database.getFirstAsync<Site>(selectCurrentSite, connectionId));
}

export function removeSiteCatalog(connectionId: string): Promise<void> {
  return withDatabase(async database => {
    await database.runAsync('DELETE FROM site_catalogs WHERE connection_id = ?', connectionId);
  });
}

function parseLegacySelection(value: string | null | undefined, baseUrl: string): Site | null {
  if (!value) return null;
  try {
    const { id, name, domain, organization, serverUrl } = JSON.parse(value) as Partial<Site & { serverUrl: string }>;
    if (serverUrl !== baseUrl || typeof id !== 'string' || typeof name !== 'string'
      || typeof domain !== 'string' || typeof organization !== 'string') return null;
    return { id, name, domain, organization };
  } catch {
    return null;
  }
}

export function restoreSiteStorage(connections: readonly ConnectionProfile[], legacyConnectionId: string | null): Promise<void> {
  return withDatabase(async database => {
    const legacyKeys = (await AsyncStorage.getAllKeys()).filter(
      key => key === legacySelectionKey || key.startsWith(`${legacySelectionKey}.`),
    );
    const snapshots = new Map(legacyKeys.length ? await AsyncStorage.multiGet(legacyKeys) : []);
    const knownIds = JSON.stringify(connections.map(({ connectionId }) => connectionId));
    await database.withTransactionAsync(async () => {
      await database.runAsync('DELETE FROM site_catalogs WHERE connection_id NOT IN (SELECT value FROM json_each(?))', knownIds);
      for (const { connectionId, baseUrl } of connections) {
        const scoped = parseLegacySelection(snapshots.get(`${legacySelectionKey}.${connectionId}`), baseUrl);
        const site = scoped ?? (connectionId === legacyConnectionId
          ? parseLegacySelection(snapshots.get(legacySelectionKey), baseUrl)
          : null);
        if (!site) continue;
        // A current catalog already reflects a completed import or a newer server response.
        const { changes } = await database.runAsync(addCatalog, connectionId);
        if (changes === 0) continue;
        await database.runAsync(upsertSites, connectionId, JSON.stringify([site]));
        await database.runAsync(selectSite, connectionId, site.id);
      }
    });
    if (legacyKeys.length) await AsyncStorage.multiRemove(legacyKeys).catch(() => {});
  });
}
