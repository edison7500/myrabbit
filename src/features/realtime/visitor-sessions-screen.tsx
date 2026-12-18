import { Redirect } from 'expo-router';
import { useCallback, useState } from 'react';
import { getRealtimeVisitorSessions } from '@/api/rybbit/realtime-visitor';
import { localizedDateRangeLabel } from '@/components/analytics-date-labels';
import { Screen } from '@/components/screen';
import { useChartResource } from '@/features/explore/use-chart-resource';
import { useLanguage } from '@/stores/language';
import { VisitorSessions } from './visitor-sessions';
import type { VisitorSessionsQuery } from './visitor-sessions-context';

export default function VisitorSessionsScreen({ query }: { query: VisitorSessionsQuery }) {
  const { language, text } = useLanguage();
  const { target, context, name, total } = query;
  const [page, setPage] = useState(1);
  const load = useCallback((signal: AbortSignal) => getRealtimeVisitorSessions(target, context, page, signal),
    [target, context, page]);
  const sessions = useChartResource(load);
  // Resolve the filtered session instead of assuming it is the one tapped in Realtime.
  if (page === 1 && sessions.data?.length === 1) {
    return <Redirect href={{ pathname: '/(tabs)/realtime/sessions/[sessionId]',
      params: { sessionId: sessions.data[0].session_id } }} />;
  }
  const range = localizedDateRangeLabel(context.dateRange, language);
  const filters = context.filters.length ? text(' · Filtered', ' · 已筛选') : '';
  return <Screen title={text('Visitor Sessions', '访客会话')} description={`${name} · ${range}${filters}`} navigationHeader tabScreen
    refreshing={sessions.loading && !!sessions.data} onRefresh={sessions.reload}>
    <VisitorSessions resource={sessions} total={total} timeZone={context.timeZone} page={page} onChange={setPage} />
  </Screen>;
}
