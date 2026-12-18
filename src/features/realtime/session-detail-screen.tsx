import { Activity, Clock, Eye, MousePointerClick } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { getSessionDetails, type SessionEvent } from '@/api/rybbit/realtime';
import { EmptyState, ErrorState, LoadingState } from '@/components/content-state';
import { Screen } from '@/components/screen';
import { createThemedStyles } from '@/constants/themed-styles';
import { spacing, typography } from '@/constants/theme';
import { useChartResource } from '@/features/explore/use-chart-resource';
import { localizeError } from '@/localization/errors';
import { useLanguage } from '@/stores/language';
import { useSession } from '@/stores/session';
import { useTheme } from '@/stores/theme';
import { sessionDuration } from './session-presentation';
import { Rows, VisitorMetadata, VisitorSection } from './visitor-detail-sections';
import { SessionPager } from './visitor-sessions';

export default function SessionDetailScreen({ sessionId }: { sessionId: string }) {
  const { connectionId, serverUrl, site, timeZone } = useSession();
  if (!serverUrl || !site) return null;
  return <SessionDetail key={JSON.stringify([connectionId, serverUrl, site.id, sessionId])} sessionId={sessionId}
    serverUrl={serverUrl} connectionId={connectionId} siteId={site.id} timeZone={timeZone} />;
}

function SessionDetail({ sessionId, connectionId, serverUrl, siteId, timeZone }: {
  sessionId: string; connectionId?: string | null; serverUrl: string; siteId: string; timeZone: string;
}) {
  const { language, text } = useLanguage();
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  const [page, setPage] = useState(1);
  const load = useCallback(async (signal: AbortSignal) => {
    const details = await getSessionDetails({ connectionId, serverUrl, siteId }, sessionId, page, signal);
    return details && { ...details, page };
  }, [connectionId, serverUrl, siteId, sessionId, page]);
  const { data, error, loading, reload } = useChartResource(load, sessionId);
  const session = data?.session;
  const date = (value: string) => new Date(value).toLocaleString(language, { dateStyle: 'medium', timeStyle: 'medium', timeZone });
  const failure = error ? <ErrorState message={localizeError(error, language)} onRetry={reload} /> : null;
  return <Screen title={text('Session Details', '会话详情')} navigationHeader tabScreen description={null}
    refreshing={loading && data?.page === page} onRefresh={reload}>
    {session && data ? <>
      <VisitorSection title={text('Session summary', '会话概况')} icon={Clock}>
        <Rows rows={[
          [text('Started', '开始时间'), date(session.session_start)],
          [text('Last activity', '最后活动'), date(session.session_end)],
          [text('Duration', '时长'), sessionDuration(session.session_duration, language)],
          [text('Pageviews', '浏览量'), session.pageviews?.toLocaleString(language)],
          [text('Total recorded events', '记录的事件总数'), session.events?.toLocaleString(language)],
          [text('Session ID', '会话 ID'), session.session_id],
        ]} />
      </VisitorSection>
      <VisitorSection title={text('Timeline', '活动时间线') + (data.total == null ? '' : ` · ${data.total.toLocaleString(language)}`)}
        icon={Activity} accessory={<SessionPager page={page} hasMore={data.page === page && data.hasMore} onChange={setPage} />}>
        {failure}
        {data.page !== page ? loading && <LoadingState message={text('Loading events…', '正在加载事件…')} />
          : data.events.length ? data.events.map((event, index) => <EventRow key={`${page}-${index}`} event={event} timeZone={timeZone} />)
            : <Text style={styles.secondary}>{text('No events on this page.', '本页暂无事件。')}</Text>}
      </VisitorSection>
      <VisitorMetadata session={session} />
    </> : failure ?? (loading
      ? <LoadingState variant="cards" message={text('Loading session…', '正在加载会话…')} />
      : <EmptyState message={text('This session is unavailable or has no events.', '此会话不可用或没有事件。')} />)}
  </Screen>;
}

function EventRow({ event, timeZone }: { event: SessionEvent; timeZone: string }) {
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const labels: Record<string, string> = {
    pageview: text('Pageview', '页面浏览'), custom_event: text('Custom event', '自定义事件'),
    button_click: text('Button click', '按钮点击'), outbound: text('Outbound link', '外部链接'),
    copy: text('Copy', '复制'), form_submit: text('Form submission', '提交表单'),
    input_change: text('Input change', '输入变更'), error: text('Error', '错误'),
  };
  const isPage = event.type === 'pageview';
  const Icon = isPage ? Eye : MousePointerClick;
  const label = Object.hasOwn(labels, event.type) ? labels[event.type] : event.type;
  const title = (isPage ? event.title : event.name) || label;
  const time = new Date(event.timestamp).toLocaleTimeString(language, { timeStyle: 'medium', timeZone });
  return <View style={styles.event}>
    <Icon size={17} color={isPage ? colors.accent : colors.warning} accessible={false} />
    <View style={styles.body}>
      <View style={styles.line}>
        <Text selectable style={styles.title}>{title}</Text>
        <Text selectable style={styles.time}>{time}</Text>
      </View>
      {event.hostname || event.path ? <Text selectable style={styles.secondary}>{event.hostname}{event.path}</Text> : null}
    </View>
  </View>;
}

const themedStyles = createThemedStyles(colors => ({
  event: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border },
  body: { flex: 1, minWidth: 0, gap: spacing.xs },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: spacing.xs, justifyContent: 'space-between' },
  title: { ...typography.label, fontWeight: '600', flexShrink: 1, color: colors.text },
  time: { ...typography.caption, color: colors.muted, fontVariant: ['tabular-nums'] },
  secondary: { ...typography.label, color: colors.muted },
}));
