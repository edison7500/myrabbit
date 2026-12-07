import type { Site } from '@/api/rybbit/client';

export type SiteCatalog = {
  sites: Site[];
  lastSyncedAtMs: number | null;
};

export function copySite({ id, name, domain, organization }: Site): Site {
  return { id, name, domain, organization };
}

export function siteSnapshots(sites: readonly Site[]): Site[] {
  return [...new Map(sites.map(site => [site.id, copySite(site)])).values()];
}
