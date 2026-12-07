import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { analyticsTimeZone, type AnalyticsDateRange } from '@/api/rybbit/date-range';
import { isValidAnalyticsTimeZone, type AnalyticsFilter, type AnalyticsQueryContext } from '@/api/rybbit/analytics-context';
import { getSitesForConnection, type Site } from '@/api/rybbit/client';
import { activateConnection, clearConnection, loadConnection, loadConnections, saveConnection } from '@/storage/connection';
import type { ConnectionConfig, ConnectionProfile, ConnectionProfiles } from '@/storage/connection-config';
import { loadDateRange, saveDateRange } from '@/storage/date-range';
import { loadSelectedSite, loadSiteCatalog, removeSiteCatalog, replaceSiteCatalog, restoreSiteStorage, saveSelectedSite } from '@/storage/selected-site';
import { setWidgetContext, setWidgetDateRange } from '@/features/widgets/widget-sync';

type Session = {
  ready: boolean;
  serverUrl: string | null;
  connectionId: string | null;
  connections: readonly ConnectionProfile[];
  site: Site | null;
  dateRange: AnalyticsDateRange;
  timeZone: string;
  filters: readonly AnalyticsFilter[];
  analyticsContext: AnalyticsQueryContext | null;
  selectDateRange: (range: AnalyticsDateRange, options?: { syncFromDashboard: boolean }) => void;
  selectTimeZone: (timeZone: string) => void;
  selectFilters: (filters: readonly AnalyticsFilter[]) => void;
  selectSite: (site: Site, connectionId?: string) => Promise<void>;
  syncSiteCatalog: (connectionId: string, signal: AbortSignal) => Promise<Site[]>;
  saveConnection: (config: ConnectionConfig, replaceId?: string) => Promise<void>;
  switchConnection: (connectionId: string) => Promise<void>;
  removeConnection: (connectionId: string) => Promise<void>;
};
const SessionContext = createContext<Session | null>(null);
const noConnections: ConnectionProfiles = { connections: [], activeConnectionId: null, legacyConnectionId: null };

export function SessionProvider({ children }: PropsWithChildren) {
  const [ready, setReady] = useState(false);
  const [profiles, setProfiles] = useState(noConnections);
  const currentProfiles = useRef(profiles);
  const pendingMutation = useRef(Promise.resolve());
  const syncVersion = useRef(0);
  const committedSyncs = useRef(new Map<string, number>());
  const { connections, activeConnectionId: connectionId } = profiles;
  const serverUrl = connections.find(profile => profile.connectionId === connectionId)?.baseUrl ?? null;
  const [site, setSite] = useState<Site | null>(null);
  const currentSite = useRef<Site | null>(null);
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>({ preset: 'today' });
  const [timeZone, setTimeZone] = useState(analyticsTimeZone);
  const [filters, setFilters] = useState<readonly AnalyticsFilter[]>([]);
  useEffect(() => {
    let active = true;
    async function restore() {
      const restoredTimeZone = analyticsTimeZone();
      const [loaded, restoredDateRange] = await Promise.all([
        loadConnections().catch(() => null),
        loadDateRange().catch(() => ({ preset: 'today' as const })),
      ]);
      const saved = loaded ?? noConnections;
      if (loaded) await restoreSiteStorage(saved.connections, saved.legacyConnectionId).catch(() => {});
      if (!active) return;
      setDateRange(restoredDateRange);
      setWidgetDateRange(restoredDateRange);
      const id = saved.activeConnectionId;
      const profile = saved.connections.find(connection => connection.connectionId === id);
      const usable = profile && await loadConnection(profile.connectionId).then(config => !!config?.apiKey.trim()).catch(() => false);
      if (!active) return;
      const next = usable ? saved : { ...saved, activeConnectionId: null };
      currentProfiles.current = next;
      setProfiles(next);
      const restored = profile && usable ? await loadSelectedSite(profile.connectionId).catch(() => null) : null;
      if (active) {
        setWidgetContext(usable ? profile.baseUrl : null, restored, restoredTimeZone, next.activeConnectionId);
        currentSite.current = restored;
        setSite(restored);
      }
    }
    restore().catch(() => {}).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);

  const queueMutation = useCallback(<Result,>(mutate: () => Promise<Result>) => {
    const mutation = pendingMutation.current.then(mutate);
    pendingMutation.current = mutation.then(() => {}, () => {});
    return mutation;
  }, []);

  const selectDateRange = useCallback((range: AnalyticsDateRange, options?: { syncFromDashboard: boolean }) => {
    const selection = serverUrl && site && !options?.syncFromDashboard ? {
      context: { connectionId, serverUrl, siteId: site.id, dateRange: range, timeZone, filters: [] }, site,
    } : undefined;
    setWidgetDateRange(range, selection);
    setDateRange(range);
    void saveDateRange(range).catch(() => {});
  }, [connectionId, serverUrl, site, timeZone]);

  const applyProfiles = useCallback((next: ConnectionProfiles, nextSite: Site | null) => {
    const activeProfile = next.connections.find(profile => profile.connectionId === next.activeConnectionId);
    currentProfiles.current = next;
    currentSite.current = nextSite;
    setWidgetContext(activeProfile?.baseUrl ?? null, nextSite, timeZone, next.activeConnectionId);
    setSite(nextSite);
    setFilters([]);
    setProfiles(next);
  }, [timeZone]);

  const selectSite = useCallback((nextSite: Site, targetConnectionId?: string) => queueMutation(async () => {
    const current = currentProfiles.current;
    if (targetConnectionId === undefined && current.activeConnectionId !== connectionId) {
      throw new Error('The connection changed. Try again.');
    }
    const id = targetConnectionId ?? connectionId;
    const profile = current.connections.find(entry => entry.connectionId === id);
    if (!profile) throw new Error('This saved connection is no longer available.');

    // Persist the chosen site before making its connection active so the dashboard
    // always opens with a complete selection.
    await saveSelectedSite(profile.connectionId, nextSite);
    const next = current.activeConnectionId === id ? current : await activateConnection(profile.connectionId);
    applyProfiles(next, nextSite);
  }), [applyProfiles, connectionId, queueMutation]);

  const syncSiteCatalog = useCallback(async (id: string, signal: AbortSignal) => {
    const version = ++syncVersion.current;
    const sites = await getSitesForConnection(id, signal);
    return queueMutation(async () => {
      if (signal.aborted) {
        const error = new Error('Cancelled');
        error.name = 'AbortError';
        throw error;
      }
      const current = currentProfiles.current;
      if (!current.connections.some(profile => profile.connectionId === id)) {
        throw new Error('This saved connection is no longer available.');
      }
      if ((committedSyncs.current.get(id) ?? 0) > version) return (await loadSiteCatalog(id)).sites;

      await replaceSiteCatalog(id, sites);
      committedSyncs.current.set(id, version);
      const selected = currentSite.current;
      if (current.activeConnectionId === id && selected) {
        const updated = sites.find(entry => entry.id === selected.id);
        if (updated) {
          currentSite.current = updated;
          setSite(updated);
        } else {
          applyProfiles(current, null);
        }
      }
      return sites;
    });
  }, [applyProfiles, queueMutation]);

  async function discardSiteCatalog(id: string) {
    committedSyncs.current.delete(id);
    // A failed cleanup is retried against the saved profile list on startup.
    await removeSiteCatalog(id).catch(() => {});
  }

  function save(config: ConnectionConfig, replaceId?: string) {
    return queueMutation(async () => {
      const next = await saveConnection(config, replaceId);
      applyProfiles(next, null);
      if (replaceId) await discardSiteCatalog(replaceId);
    });
  }

  function switchConnection(id: string) {
    return queueMutation(async () => {
      const current = currentProfiles.current;
      if (current.activeConnectionId === id) return;
      const profile = current.connections.find(connection => connection.connectionId === id);
      if (!profile) throw new Error('This saved connection is no longer available.');
      const saved = await loadSelectedSite(id).catch(() => null);
      const next = await activateConnection(id);
      applyProfiles(next, saved);
    });
  }

  function removeConnection(id: string) {
    return queueMutation(async () => {
      const current = currentProfiles.current;
      const next = await clearConnection(id);
      if (current.activeConnectionId === id) applyProfiles(next, null);
      else {
        // Credential availability may have disabled the active selection during startup.
        const remaining = { ...next, activeConnectionId: current.activeConnectionId };
        currentProfiles.current = remaining;
        setProfiles(remaining);
      }
      await discardSiteCatalog(id);
    });
  }

  function selectTimeZone(nextTimeZone: string) {
    if (!isValidAnalyticsTimeZone(nextTimeZone)) throw new Error('Choose a valid analytics timezone.');
    setWidgetContext(serverUrl, site, nextTimeZone, connectionId);
    setTimeZone(nextTimeZone);
  }

  const analyticsContext = useMemo<AnalyticsQueryContext | null>(() => serverUrl && site ? ({
    connectionId, serverUrl, siteId: site.id, dateRange, timeZone, filters,
  }) : null, [connectionId, dateRange, filters, serverUrl, site, timeZone]);

  return <SessionContext value={{ ready, serverUrl, connectionId, connections, site, dateRange, timeZone, filters, analyticsContext,
    selectDateRange, selectTimeZone, selectFilters: setFilters, selectSite, syncSiteCatalog,
    saveConnection: save, switchConnection, removeConnection }}>{children}</SessionContext>;
}

export function useSession() {
  const session = use(SessionContext);
  if (!session) throw new Error('SessionProvider is required.');
  return session;
}
