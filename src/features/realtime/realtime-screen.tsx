import { useLanguage } from '@/stores/language';
import { localizeError } from '@/localization/errors';
import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import { ArrowRight, ChevronDown, ChevronRight, Eye, Globe, Laptop, Link2, MousePointerClick, Rabbit, RefreshCw, Smartphone, Tablet } from 'lucide-react-native';
import { useFocusEffect, useNavigation } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, FlatList, Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { getRealtimeSessions, type RealtimeSession } from '@/api/rybbit/realtime';
import { EmptyState, ErrorState, LoadingState } from '@/components/content-state';
import { layout, radii } from '@/constants/theme';
import { useSession } from '@/stores/session';
import { countryFlag, referrerLabel, sessionDuration, sessionIsActive, visitorIdentity } from './session-presentation';

type Loader = typeof getRealtimeSessions;
export default function RealtimeScreen() {
  const { serverUrl, site } = useSession();
  return <RealtimeTable key={`${serverUrl}/${site?.id}`} />;
}

export function RealtimeTable({ loadSessions = getRealtimeSessions }: { loadSessions?: Loader }) {
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { serverUrl, site, timeZone } = useSession();
  const navigation = useNavigation(process.env.EXPO_OS === 'ios' ? undefined : '/');
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width - insets.left - insets.right >= 1000;
  const [rows, setRows] = useState<RealtimeSession[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pullRefreshing, setPullRefreshing] = useState(false);
  const [updated, setUpdated] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now);
  const [expanded, setExpanded] = useState<string | null>(null);
  const refresh = useRef<(pull?: boolean) => void>(() => {});
  useFocusEffect(useCallback(() => {
    if (!serverUrl || !site) return;
    let active = true;
    let controller: AbortController | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll(pull = false) {
      clearTimeout(timer);
      controller?.abort();
      const next = new AbortController();
      controller = next;
      setBusy(true);
      setPullRefreshing(pull);
      setNow(Date.now());
      try {
        const result = await loadSessions(serverUrl!, site!.id, next.signal);
        if (active && !next.signal.aborted) { setRows(result); setError(''); setUpdated(Date.now()); }
      } catch (issue) {
        if (active && !next.signal.aborted) setError(issue instanceof Error ? issue.message : 'Could not load sessions.');
      } finally {
        if (active && !next.signal.aborted) {
          setBusy(false);
          setPullRefreshing(false);
          setNow(Date.now());
          timer = setTimeout(() => { void poll(); }, 30_000);
        }
      }
    }
    function resume(pull = false) {
      if (AppState.currentState === 'active' || AppState.currentState === null) void poll(pull);
    }
    refresh.current = resume;
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') resume();
      else { clearTimeout(timer); controller?.abort(); setBusy(false); setPullRefreshing(false); }
    });
    resume();
    return () => { active = false; clearTimeout(timer); controller?.abort(); subscription.remove(); refresh.current = () => {}; };
  }, [loadSessions, serverUrl, site]));
  useFocusEffect(useCallback(() => {
    const renderRefresh = () => <Pressable accessibilityRole="button" accessibilityLabel={text('Refresh realtime visits', '刷新实时访问')}
      accessibilityState={{ disabled: busy, busy }} disabled={busy}
      onPress={() => refresh.current()} style={({ pressed }) => [styles.refresh, pressed && { opacity: 0.6 }]}>
      <RefreshIcon busy={busy} />
    </Pressable>;
    navigation.setOptions({
      headerRight: renderRefresh,
      unstable_headerRightItems: () => [{ type: 'custom', element: renderRefresh(), hidesSharedBackground: process.env.EXPO_OS !== 'ios' }],
    });
    return () => navigation.setOptions({ headerRight: undefined, unstable_headerRightItems: undefined });
  }, [busy, navigation, styles.refresh, text]));
  const time = (date: string | number) => new Date(date).toLocaleTimeString(language === 'zh-Hans' ? language : undefined, { hour: 'numeric', minute: '2-digit', timeZone });
  const errorMessage = localizeError(error, language);
  return <SafeAreaView edges={['left', 'right']} style={styles.root}>
    <FlatList data={rows ?? []} keyExtractor={row => row.session_id}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={[styles.content, { paddingBottom: process.env.EXPO_OS === 'web' ? 110 + insets.bottom : 24 }]}
      refreshControl={<RefreshControl refreshing={pullRefreshing} onRefresh={() => refresh.current(true)} tintColor={colors.accent} />}
      ListHeaderComponent={<View style={styles.header}>
        <View style={styles.headingRow}>
          <View style={{ flex: 1, gap: 6 }}>
            <Text selectable numberOfLines={1} style={styles.site}>{site?.name || site?.domain}</Text>
            <Text style={styles.secondary}>{text('Last 30 minutes · Latest 100 sessions', '最近 30 分钟 · 最新 100 次会话')}</Text>
          </View>
        </View>
        <View style={styles.headingRow}>
          <Text style={styles.count}>{rows === null ? text('Recent visits', '近期访问') : text(`${rows.length}${rows.length === 100 ? '+' : ''} recent sessions`, `近期会话 ${rows.length}${rows.length === 100 ? '+' : ''} 次`)}</Text>
          <Text style={styles.secondary}>{updated ? text(`Updated ${time(updated)}`, `更新于 ${time(updated)}`) : text('Connecting…', '正在连接…')}</Text>
        </View>
        {error ? <ErrorState message={rows ? text(`${errorMessage} Showing the last successful update.`, `${errorMessage}当前显示上次成功更新的数据。`) : errorMessage} onRetry={() => refresh.current()} /> : null}
      </View>}
      ListEmptyComponent={rows === null && !error ? <LoadingState variant="realtime" message={text('Loading recent visits…', '正在加载近期访问…')} /> : rows !== null ? <EmptyState message={text('No visits in the last 30 minutes. This table refreshes every 30 seconds.', '最近 30 分钟内没有访问。列表每 30 秒刷新一次。')} /> : null}
      ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
      renderItem={({ item }) => <SessionRow session={item} wide={wide} active={sessionIsActive(item.session_end, now)}
        timestamp={time(item.session_start)} expanded={expanded === item.session_id}
        onPress={() => setExpanded(expanded === item.session_id ? null : item.session_id)} />}
      ListFooterComponent={rows?.length ? <Text style={styles.footer}>{text('Refreshes every 30 seconds · Green dot: activity within 5 minutes', '每 30 秒刷新一次 · 绿点表示最近 5 分钟内有活动')}</Text> : null}
    />
  </SafeAreaView>;
}

const refreshRotation = {
  from: { transform: [{ rotate: '0deg' }] },
  to: { transform: [{ rotate: '360deg' }] },
} as const;

function RefreshIcon({ busy }: { busy: boolean }) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  return <Animated.View accessible={false} style={busy && !reducedMotion ? {
    animationName: refreshRotation,
    animationDuration: 1000,
    animationIterationCount: 'infinite',
    animationTimingFunction: 'linear',
  } : { opacity: busy ? 0.5 : 1 }}>
    <RefreshCw color={colors.accent} size={22} accessible={false} />
  </Animated.View>;
}

function SessionRow({ session: row, wide, active, timestamp, expanded, onPress }: {
  session: RealtimeSession; wide: boolean; active: boolean; timestamp: string; expanded: boolean; onPress: () => void;
}) {
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const identity = visitorIdentity(row.user_id || row.session_id, colors, language);
  const name = row.identified_user_id || identity.name;
  const unknown = text('Unknown', '未知');
  const pageviewsLabel = text(`${row.pageviews ?? unknown} pageviews`, `浏览量 ${row.pageviews ?? unknown}`);
  const eventsLabel = text(`${row.events ?? unknown} events`, `事件数 ${row.events ?? unknown}`);
  const countryLabel = row.country || text('Unknown country', '未知国家或地区');
  const activityLabel = active ? text('recently active', '近期活跃') : text('inactive', '不活跃');
  const detailsLabel = text(
    `${name}, ${countryLabel}, ${pageviewsLabel}, ${activityLabel}, show visit details`,
    `${name}，${countryLabel}，${pageviewsLabel}，${activityLabel}，显示访问详情`,
  );
  const flag = countryFlag(row.country);
  const Device = row.device_type === 'mobile' ? Smartphone : row.device_type === 'tablet' ? Tablet : row.device_type === 'desktop' ? Laptop : Globe;
  const Chevron = expanded ? ChevronDown : ChevronRight;
  const route = <View style={[styles.route, wide && { flex: 1 }]}>
    <Text numberOfLines={1} style={[styles.path, { flex: 1 }]}>{row.entry_page || '—'}</Text>
    <ArrowRight size={14} color={colors.muted} accessible={false} />
    <Text numberOfLines={1} style={[styles.path, { flex: 1 }]}>{row.exit_page || '—'}</Text>
  </View>;
  const badges = <View style={[styles.badges, wide && { width: 290 }]}>
    <Device size={18} color={colors.muted} accessible={false} />
    <View style={styles.badge} accessibilityLabel={pageviewsLabel}><Eye color={colors.accent} size={16} accessible={false} /><Text style={styles.badgeText}>{row.pageviews ?? '—'}</Text></View>
    <View style={styles.badge} accessibilityLabel={eventsLabel}><MousePointerClick color={colors.warning} size={16} accessible={false} /><Text style={styles.badgeText}>{row.events ?? '—'}</Text></View>
    <View style={[styles.badge, { flexShrink: 1 }]}><Link2 size={15} color={colors.muted} accessible={false} /><Text numberOfLines={1} style={[styles.badgeText, { flexShrink: 1 }]}>{referrerLabel(row.referrer, language)}</Text></View>
  </View>;
  return <View style={styles.card}>
    <Pressable accessibilityRole="button" accessibilityLabel={detailsLabel}
      accessibilityState={{ expanded }} onPress={onPress} style={({ pressed }) => [styles.row, pressed && { opacity: 0.65 }]}>
      <View style={[styles.summary, !wide && { flexWrap: 'wrap' }]}>
        <View style={[styles.identity, { width: wide ? 220 : undefined, flex: wide ? undefined : 1 }]}>
          <View style={[styles.avatar, { backgroundColor: `${identity.color}18` }]}>
            <Rabbit size={24} color={identity.color} accessible={false} />
            {active ? <View style={styles.dot} /> : null}
          </View>
          <Text numberOfLines={1} style={styles.name}>{name}</Text>
          <View style={styles.location}>
            {flag ? <Text accessible={false} style={styles.flag}>{flag}</Text> : null}
            <Text style={styles.country}>{row.country || '—'}</Text>
          </View>
        </View>
        {!wide ? <Chevron size={18} color={colors.muted} accessible={false} /> : null}
        {wide ? badges : null}{wide ? route : null}
        {wide ? <Text style={styles.timestamp}>{timestamp} · {sessionDuration(row.session_duration, language)}</Text> : null}
        {wide ? <Chevron size={18} color={colors.muted} accessible={false} /> : null}
      </View>
      {!wide ? <>{badges}{route}<Text style={styles.timestamp}>{timestamp} · {sessionDuration(row.session_duration, language)}</Text></> : null}
    </Pressable>
    {expanded ? <View style={styles.details}>{[
      [text('Visitor ID', '访客 ID'), row.user_id || unknown], [text('Session', '会话'), row.session_id],
      [text('Location', '位置'), [row.city, row.region, row.country].filter(Boolean).join(text(', ', '，')) || unknown],
      [text('Device', '设备'), [row.browser, row.operating_system, row.device_type].filter(Boolean).join(' · ') || unknown],
      [text('Source', '来源'), row.referrer || text('Direct', '直接访问')], [text('Entry page', '入口页'), row.entry_page || '—'], [text('Latest page', '最后浏览页'), row.exit_page || '—'],
    ].map(([label, value]) => <View key={label} style={{ gap: 4 }}><Text style={styles.secondary}>{label}</Text><Text selectable style={styles.detailText}>{value}</Text></View>)}</View> : null}
  </View>;
}
const themedStyles = createThemedStyles(colors => ({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: layout.screenPadding, width: '100%', maxWidth: 1600, alignSelf: 'center' },
  header: { gap: 20, paddingBottom: 20, paddingTop: 6 },
  headingRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  site: { color: colors.text, fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  secondary: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  refresh: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  count: { color: colors.text, fontSize: 15, fontWeight: '600' },
  card: { backgroundColor: colors.surface, borderRadius: radii.card, borderCurve: 'continuous', overflow: 'hidden' },
  row: { padding: 16, gap: 12, minHeight: 70 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 0 },
  avatar: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', right: -2, bottom: -2, width: 12, height: 12, borderRadius: 6, backgroundColor: colors.positive, borderWidth: 2, borderColor: colors.surface },
  name: { color: colors.text, fontSize: 14, fontWeight: '500', flexShrink: 1 },
  location: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 0 },
  flag: { fontSize: 18, lineHeight: 24 },
  country: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 7, paddingVertical: 4, borderRadius: 5, backgroundColor: colors.secondarySurface },
  badgeText: { color: colors.muted, fontSize: 12, fontVariant: ['tabular-nums'] },
  route: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  path: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  timestamp: { color: colors.muted, fontSize: 12, fontVariant: ['tabular-nums'] },
  details: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, padding: 16, gap: 14, backgroundColor: colors.secondarySurface },
  detailText: { color: colors.text, fontSize: 14, lineHeight: 20 },
  footer: { color: colors.muted, fontSize: 11, lineHeight: 18, textAlign: 'center', paddingVertical: 20 },
}));
