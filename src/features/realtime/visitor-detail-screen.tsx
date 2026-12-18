import * as Clipboard from 'expo-clipboard';
import { useFocusEffect } from 'expo-router';
import { Check, Clock, Copy, Laptop, Rabbit } from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState } from 'react';
import { type ScrollView, Text, View } from 'react-native';
import { isValidAnalyticsTimeZone, type AnalyticsFilter } from '@/api/rybbit/analytics-context';
import type { AnalyticsDateRange } from '@/api/rybbit/date-range';
import type { RealtimeSession } from '@/api/rybbit/realtime';
import {
  getRealtimeVisitor, getRealtimeVisitorActivity, getRealtimeVisitorEvents,
  getRealtimeVisitorJourneys, getRealtimeVisitorSessions, getRealtimeVisitorTopPages,
  RealtimeVisitorNotFoundError, type RealtimeVisitorTarget,
} from '@/api/rybbit/realtime-visitor';
import { Surface } from '@/components/analytics-ui';
import { EmptyState, ErrorState, LoadingState } from '@/components/content-state';
import { Screen } from '@/components/screen';
import { createThemedStyles } from '@/constants/themed-styles';
import { radii, spacing, typography } from '@/constants/theme';
import { useChartResource } from '@/features/explore/use-chart-resource';
import { localizeError } from '@/localization/errors';
import { useLanguage } from '@/stores/language';
import { useSession } from '@/stores/session';
import { useTheme } from '@/stores/theme';
import { getRealtimeSessionSeed } from './realtime-visitor-source';
import { sessionIsActive, visitorIdentity } from './session-presentation';
import { VisitorAction, VisitorDateFilters } from './visitor-detail-controls';
import { VisitorSection, VisitorActivity, VisitorJourneys, VisitorMetadata, VisitorRankings, VisitorStats } from './visitor-detail-sections';
import { VisitorSessionRow, VisitorSessions } from './visitor-sessions';

type RouteProps = { visitorId: string; sessionId?: string; sessionOnly?: boolean };

export default function VisitorDetailScreen({ visitorId, sessionId, sessionOnly }: RouteProps) {
  const { connectionId, serverUrl, site, timeZone } = useSession();
  if (!serverUrl || !site) return null;
  return <VisitorDetail key={JSON.stringify([connectionId, serverUrl, site.id, visitorId, sessionId, sessionOnly])}
    source={{ connectionId, serverUrl, siteId: site.id, userId: visitorId }} sessionId={sessionId}
    sessionOnly={sessionOnly === true} domain={site.domain} timeZone={timeZone} />;
}

function VisitorDetail({ source, sessionId, sessionOnly, domain, timeZone }: {
  source: RealtimeVisitorTarget;
  sessionId?: string;
  sessionOnly: boolean;
  domain: string;
  timeZone: string;
}) {
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { userId, connectionId, serverUrl, siteId } = source;
  const [session] = useState<RealtimeSession | undefined>(() => {
    const clicked = getRealtimeSessionSeed(source, sessionId);
    return clicked && (clicked.user_id === userId || clicked.identified_user_id === userId || sessionOnly) ? clicked : undefined;
  });
  const [range, setRange] = useState<AnalyticsDateRange>({ preset: 'today' });
  const [filters, setFilters] = useState<readonly AnalyticsFilter[]>([]);
  const [tab, setTab] = useState<'pages' | 'events'>('pages');
  const [steps, setSteps] = useState(3);
  const [now, setNow] = useState(Date.now);
  const [copyStatus, setCopyStatus] = useState<'copied' | 'failed'>();
  const scroll = useRef<ScrollView>(null);

  useFocusEffect(useCallback(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []));
  const target = useMemo(() => ({ connectionId, serverUrl, siteId, userId }), [connectionId, serverUrl, siteId, userId]);
  const context = useMemo(() => ({ connectionId, serverUrl, siteId, timeZone, dateRange: range, filters }),
    [connectionId, serverUrl, siteId, timeZone, range, filters]);
  const loadProfile = useCallback(async (signal: AbortSignal) => {
    if (sessionOnly) return null;
    try {
      return await getRealtimeVisitor(target, context, signal);
    } catch (error) {
      if (error instanceof RealtimeVisitorNotFoundError) return null;
      throw error;
    }
  }, [sessionOnly, target, context]);
  const profile = useChartResource(loadProfile);
  const data = profile.data;
  const sessionFallback = !data && (sessionOnly || (range.preset === 'today' && !filters.length)) ? session : undefined;
  const relatedId = data?.identified_user_id || session?.identified_user_id || userId;
  const related = useMemo(() => ({ connectionId, serverUrl, siteId, userId: relatedId }), [connectionId, serverUrl, siteId, relatedId]);
  const loadActivity = useCallback((signal: AbortSignal) => sessionOnly ? Promise.resolve(null) :
    getRealtimeVisitorActivity(related, timeZone, signal, filters), [sessionOnly, related, timeZone, filters]);
  const loadRankings = useCallback((signal: AbortSignal) => {
    if (sessionOnly) return Promise.resolve(null);
    return tab === 'pages' ? getRealtimeVisitorTopPages(related, context, signal) : getRealtimeVisitorEvents(related, context, signal);
  }, [sessionOnly, tab, related, context]);
  const loadJourneys = useCallback((signal: AbortSignal) => sessionOnly ? Promise.resolve(null) :
    getRealtimeVisitorJourneys(related, context, steps, signal), [sessionOnly, related, context, steps]);
  const activity = useChartResource(loadActivity);
  const rankings = useChartResource(loadRankings);
  const journeys = useChartResource(loadJourneys);
  const sessionsY = useRef(0);
  const [pagination, setPagination] = useState({ related, context, page: 1 });
  const page = pagination.related === related && pagination.context === context ? pagination.page : 1;
  const loadSessions = useCallback((signal: AbortSignal) => sessionOnly ? Promise.resolve(null) :
    getRealtimeVisitorSessions(related, context, page, signal), [sessionOnly, related, context, page]);
  const sessions = useChartResource(loadSessions);
  const refresh = () => { void sessions.reload(); void profile.reload(); void rankings.reload(); void journeys.reload(); void activity.reload(); };

  const identity = visitorIdentity(session?.user_id || userId, colors, language);
  const nameTrait = data?.traits?.name;
  const name = (typeof nameTrait === 'string' ? nameTrait.trim() : '') ||
    data?.identified_user_id || session?.identified_user_id || identity.name;
  const profileId = sessionOnly ? null : relatedId;
  const lastSeen = session?.session_end && session.session_end > (data?.last_seen ?? '') ? session.session_end : data?.last_seen;
  const isOnline = !!lastSeen && sessionIsActive(lastSeen, now);
  const localTime = data?.timezone && isValidAnalyticsTimeZone(data.timezone) ? new Date(now).toLocaleTimeString(language, {
    hour: 'numeric', minute: '2-digit', timeZone: data.timezone,
  }) : null;
  const city = data?.city || session?.city;

  async function copyId() {
    if (!profileId) return;
    try {
      setCopyStatus(await Clipboard.setStringAsync(profileId) ? 'copied' : 'failed');
    } catch {
      setCopyStatus('failed');
    }
  }

  return <Screen title={text('Visitor', '访客详情')} description={null} navigationHeader tabScreen scrollRef={scroll}
    refreshing={!sessionOnly && profile.loading} onRefresh={sessionOnly ? undefined : refresh}>
    {!sessionOnly ? <VisitorDateFilters range={range} timeZone={timeZone} filters={filters} onRangeChange={setRange} onFiltersChange={setFilters} /> : null}
    <Surface style={styles.profile}>
      <View style={styles.header}>
        <View style={[styles.avatar, { backgroundColor: `${identity.color}20` }]}>
          <Rabbit size={31} color={identity.color} strokeWidth={1.8} accessible={false} />
        </View>
        <View style={styles.profileText}>
          <Text accessibilityRole="header" selectable style={styles.name}>{name}</Text>
          {lastSeen ? <View style={styles.online}>
            <View style={[styles.dot, isOnline && styles.onlineDot]} />
            <Text style={isOnline ? styles.onlineLabel : styles.secondary}>{isOnline ? text('Online', '在线') : text('Offline', '离线')}</Text>
          </View> : null}
        </View>
      </View>
      {profileId || localTime ? <View style={styles.infoRow}>
        {profileId ? <View style={styles.idGroup}>
          <Text selectable numberOfLines={1} style={styles.id}>{profileId}</Text>
          <VisitorAction label={text('Copy visitor ID', '复制访客 ID')} showLabel={false} onPress={() => { void copyId(); }}
            icon={copyStatus === 'copied' ? <Check size={18} color={colors.positive} accessible={false} /> : <Copy size={17} color={colors.accent} accessible={false} />} />
        </View> : null}
        {localTime ? <View style={styles.localTime}>
          <Clock color={colors.muted} size={15} accessible={false} />
          <Text selectable numberOfLines={1} style={styles.secondary}>{localTime}</Text>
          {city ? <Text selectable numberOfLines={1} style={[styles.secondary, styles.city]}>· {city}</Text> : null}
        </View> : null}
      </View> : null}
      {copyStatus ? <Text accessibilityLiveRegion="polite" style={copyStatus === 'failed' ? styles.error : styles.secondary}>
        {copyStatus === 'copied' ? text('Visitor ID copied.', '已复制访客 ID。') : text('Could not copy the visitor ID.', '无法复制访客 ID。')}
      </Text> : null}
      {data?.ip ? <Text selectable style={styles.secondary}>{data.ip}</Text> : null}
    </Surface>

    {profile.error ? <ErrorState message={localizeError(profile.error, language)} onRetry={profile.reload} />
      : !sessionOnly && profile.loading && !data ? <LoadingState variant="cards" message={text('Loading visitor profile…', '正在加载访客详情…')} />
        : !sessionOnly && !data ? <EmptyState message={text('Visitor details are unavailable for this range.', '此时段暂无访客详情。')} /> : null}
    {sessionOnly && !session ? <EmptyState message={text('Return to Realtime to reopen this session.', '返回实时页面后可重新打开此会话。')} /> : null}
    {data || sessionFallback ? <>
      {sessionFallback ? <VisitorSection title={text('Realtime session', '实时会话')} icon={Laptop}>
        <VisitorSessionRow session={sessionFallback} timeZone={timeZone} />
        <Text selectable style={styles.secondary}>{text('Session ID', '会话 ID')} · {sessionFallback.session_id}</Text>
      </VisitorSection> : null}
      <VisitorStats profile={data} session={sessionFallback} now={now} timeZone={timeZone}
        onSessionsPress={sessionOnly ? undefined : () => scroll.current?.scrollTo({ y: sessionsY.current, animated: true })} />
    </> : null}
    {!sessionOnly ? <VisitorRankings tab={tab} onTabChange={setTab} resource={rankings} domain={domain} /> : null}
    {data || sessionFallback ? <VisitorMetadata profile={data} session={sessionFallback} /> : null}
    {!sessionOnly ? <>
      <VisitorActivity resource={activity} timeZone={timeZone} onDateSelect={date => {
        setRange({ preset: 'custom', startDate: date, endDate: date });
        scroll.current?.scrollTo({ y: 0, animated: false });
      }} />
      <VisitorJourneys resource={journeys} steps={steps} onStepsChange={setSteps} />
      <View onLayout={event => { sessionsY.current = event.nativeEvent.layout.y; }}>
        <VisitorSessions resource={sessions} total={data?.sessions} timeZone={timeZone} page={page}
          onChange={page => setPagination({ related, context, page })} />
      </View>
    </> : null}

  </Screen>;
}

const themedStyles = createThemedStyles(colors => ({
  profile: { gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { alignItems: 'center', justifyContent: 'center', width: 58, height: 58, borderRadius: radii.card, borderCurve: 'continuous' },
  profileText: { flex: 1, gap: spacing.xs },
  name: { ...typography.title, color: colors.text },
  secondary: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  idGroup: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  id: { flexShrink: 1, color: colors.text, fontSize: 14, fontVariant: ['tabular-nums'] },
  localTime: { maxWidth: '55%', marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  city: { flexShrink: 1 },
  online: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  onlineLabel: { color: colors.positive, fontSize: 14, fontWeight: '600' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.muted },
  onlineDot: { backgroundColor: colors.positive },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
}));
