import type { Site } from '@/api/rybbit/client';
import type { ConnectionProfile } from './connection-config';
import { copySite, siteSnapshots, type SiteCatalog } from './site-catalog-types';

export type { SiteCatalog } from './site-catalog-types';

type StoredCatalog = SiteCatalog & { selectedSiteId: string | null };

const catalogs = new Map<string, StoredCatalog>();

export async function loadSiteCatalog(connectionId: string): Promise<SiteCatalog> {
  const catalog = catalogs.get(connectionId);
  return { sites: catalog?.sites.map(copySite) ?? [], lastSyncedAtMs: catalog?.lastSyncedAtMs ?? null };
}

export async function replaceSiteCatalog(connectionId: string, sites: readonly Site[]): Promise<void> {
  const snapshot = siteSnapshots(sites);
  const selectedSiteId = catalogs.get(connectionId)?.selectedSiteId ?? null;
  catalogs.set(connectionId, {
    sites: snapshot,
    lastSyncedAtMs: Date.now(),
    selectedSiteId: snapshot.some(site => site.id === selectedSiteId) ? selectedSiteId : null,
  });
}

export async function saveSelectedSite(connectionId: string, site: Site): Promise<void> {
  const catalog = catalogs.get(connectionId);
  if (!catalog?.sites.some(entry => entry.id === site.id)) throw new Error('This site is no longer available.');
  catalog.selectedSiteId = site.id;
}

export async function loadSelectedSite(connectionId: string): Promise<Site | null> {
  const catalog = catalogs.get(connectionId);
  const site = catalog?.sites.find(entry => entry.id === catalog.selectedSiteId);
  return site ? copySite(site) : null;
}

export async function removeSiteCatalog(connectionId: string): Promise<void> {
  catalogs.delete(connectionId);
}

export async function restoreSiteStorage(connections: readonly ConnectionProfile[]): Promise<void> {
  const knownIds = new Set(connections.map(({ connectionId }) => connectionId));
  for (const id of catalogs.keys()) if (!knownIds.has(id)) catalogs.delete(id);
}
