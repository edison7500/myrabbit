import { createContext, use, useCallback, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { analyticsTimeZone, type AnalyticsDateRange } from '@/api/rybbit/date-range';
import { isValidAnalyticsTimeZone, type AnalyticsFilter, type AnalyticsQueryContext } from '@/api/rybbit/analytics-context';
import { getSites, type Site } from '@/api/rybbit/client';
import { clearCachedAiReports } from '@/storage/ai-report-cache';
import { clearAiReportHistory } from '@/storage/ai-report-history';
import { clearConnection, loadConnection } from '@/storage/connection';
import { loadDateRange, saveDateRange } from '@/storage/date-range';
import { clearSelectedSite, restoreSelectedSite, saveSelectedSite } from '@/storage/selected-site';
import { setWidgetContext, setWidgetDateRange } from '@/features/widgets/widget-sync';

type Session = {
  ready: boolean;
  serverUrl: string | null;
  connectionId: string | null;
  site: Site | null;
  dateRange: AnalyticsDateRange;
  timeZone: string;
  filters: readonly AnalyticsFilter[];
  analyticsContext: AnalyticsQueryContext | null;
  selectDateRange: (range: AnalyticsDateRange, options?: { syncFromDashboard: boolean }) => void;
  selectTimeZone: (timeZone: string) => void;
  selectFilters: (filters: readonly AnalyticsFilter[]) => void;
  selectSite: (site: Site) => Promise<void>;
  disconnect: () => Promise<void>;
  connected: (serverUrl: string) => Promise<void>;
};
const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: PropsWithChildren) {
  const [ready, setReady] = useState(false);
  const [connection, setConnection] = useState<{ serverUrl: string; connectionId: string | null } | null>(null);
  const serverUrl = connection?.serverUrl ?? null;
  const connectionId = connection?.connectionId ?? null;
  const [site, setSite] = useState<Site | null>(null);
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>({ preset: 'today' });
  const [timeZone, setTimeZone] = useState(analyticsTimeZone);
  const [filters, setFilters] = useState<readonly AnalyticsFilter[]>([]);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    async function restore() {
      const restoredTimeZone = analyticsTimeZone();
      const [config, restoredDateRange] = await Promise.all([
        loadConnection().catch(() => null),
        loadDateRange().catch(() => ({ preset: 'today' as const })),
      ]);
      if (!active) return;
      setDateRange(restoredDateRange);
      setWidgetDateRange(restoredDateRange);
      if (!config?.apiKey.trim()) { setWidgetContext(null, null, restoredTimeZone); return; }
      setConnection({ serverUrl: config.baseUrl, connectionId: config.connectionId ?? null });
      const restored = await restoreSelectedSite(config.baseUrl, getSites, controller.signal);
      if (active) { setWidgetContext(config.baseUrl, restored, restoredTimeZone); setSite(restored); }
    }
    restore().catch(() => {}).finally(() => { if (active) setReady(true); });
    return () => { active = false; controller.abort(); };
  }, []);

  const selectDateRange = useCallback((range: AnalyticsDateRange, options?: { syncFromDashboard: boolean }) => {
    const selection = serverUrl && site && !options?.syncFromDashboard ? {
      context: { serverUrl, siteId: site.id, dateRange: range, timeZone, filters: [] }, site,
    } : undefined;
    setWidgetDateRange(range, selection);
    setDateRange(range);
    void saveDateRange(range).catch(() => {});
  }, [serverUrl, site, timeZone]);

  const selectSite = useCallback(async (nextSite: Site) => {
    if (!serverUrl) throw new Error('Configure your Rybbit connection first.');
    await saveSelectedSite(serverUrl, nextSite);
    setWidgetContext(serverUrl, nextSite, timeZone);
    setFilters([]);
    setSite(nextSite);
  }, [serverUrl, timeZone]);

  async function disconnect() {
    setWidgetContext(null, null, timeZone);
    // Keep the active connection until both local stores have been cleared.
    await clearSelectedSite();
    await clearConnection();
    const clearReports = Promise.all([clearCachedAiReports().catch(() => {}), clearAiReportHistory().catch(() => {})]);
    setSite(null);
    setConnection(null);
    setFilters([]);
    await clearReports;
  }

  function selectTimeZone(nextTimeZone: string) {
    if (!isValidAnalyticsTimeZone(nextTimeZone)) throw new Error('Choose a valid analytics timezone.');
    setWidgetContext(serverUrl, site, nextTimeZone);
    setTimeZone(nextTimeZone);
  }

  async function connected(url: string) {
    setWidgetContext(null, null, timeZone);
    const clearReports = Promise.all([clearCachedAiReports().catch(() => {}), clearAiReportHistory().catch(() => {})]);
    const nextConnection = { serverUrl: url, connectionId: null };
    setSite(null);
    setFilters([]);
    setConnection(nextConnection);
    const restoreIdentity = loadConnection().then(saved => {
      if (saved?.baseUrl === url && saved.connectionId) {
        setConnection(current => current === nextConnection ? { serverUrl: url, connectionId: saved.connectionId } : current);
      }
    }).catch(() => {});
    await Promise.all([restoreIdentity, clearSelectedSite().catch(() => {}), clearReports]);
  }

  const analyticsContext = useMemo<AnalyticsQueryContext | null>(() => serverUrl && site ? ({
    serverUrl, siteId: site.id, dateRange, timeZone, filters,
  }) : null, [dateRange, filters, serverUrl, site, timeZone]);

  return <SessionContext value={{ ready, serverUrl, connectionId, site, dateRange, timeZone, filters, analyticsContext,
    selectDateRange, selectTimeZone, selectFilters: setFilters, selectSite, disconnect, connected }}>{children}</SessionContext>;
}

export function useSession() {
  const session = use(SessionContext);
  if (!session) throw new Error('SessionProvider is required.');
  return session;
}
