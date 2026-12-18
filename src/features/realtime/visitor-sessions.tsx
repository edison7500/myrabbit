import { useRouter } from 'expo-router';
import { ArrowRight, ChevronLeft, ChevronRight, Eye, Files, Laptop, Link2, MousePointerClick, Smartphone, Tablet } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';
import type { RealtimeSession } from '@/api/rybbit/realtime';
import { visitorSessionPageSize } from '@/api/rybbit/realtime-visitor';
import { createThemedStyles } from '@/constants/themed-styles';
import { radii, spacing, typography } from '@/constants/theme';
import { useLanguage } from '@/stores/language';
import { useTheme } from '@/stores/theme';
import { referrerLabel, sessionDuration } from './session-presentation';
import { VisitorAction } from './visitor-detail-controls';
import { SectionStatus, VisitorSection } from './visitor-detail-sections';

export function SessionPager({ page, hasMore, onChange }: {
  page: number; hasMore: boolean; onChange: (page: number) => void;
}) {
  const { text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  if (page === 1 && !hasMore) return null;
  return <View style={styles.line}>
    <VisitorAction label={text('Previous page', '上一页')} disabled={page === 1}
      icon={<ChevronLeft size={18} color={colors.accent} accessible={false} />} showLabel={false} onPress={() => onChange(page - 1)} />
    <Text accessibilityLiveRegion="polite" style={styles.caption}>{text(`Page ${page}`, `第 ${page} 页`)}</Text>
    <VisitorAction label={text('Next page', '下一页')} disabled={!hasMore}
      icon={<ChevronRight size={18} color={colors.accent} accessible={false} />} showLabel={false} onPress={() => onChange(page + 1)} />
  </View>;
}

export function VisitorSessionRow({ session, timeZone }: { session: RealtimeSession; timeZone: string }) {
  const router = useRouter();
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const start = new Date(session.session_start).toLocaleString(language, {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone,
  });
  const duration = sessionDuration(session.session_duration, language);
  const device = session.device_type.toLowerCase();
  const Device = device === 'mobile' ? Smartphone : device === 'tablet' ? Tablet : Laptop;
  const views = session.pageviews?.toLocaleString(language) ?? '—';
  const events = session.events?.toLocaleString(language) ?? '—';
  const source = referrerLabel(session.referrer, language);
  const info = [session.country, session.browser, session.operating_system].filter(Boolean).join(' · ');
  return <Pressable accessibilityRole="button"
    accessibilityLabel={text(`Open session details, ${start}, ${duration}, ${views} pageviews, ${events} events`,
      `打开会话详情，${start}，${duration}，浏览量 ${views}，事件数 ${events}`)}
    onPress={() => router.push({ pathname: '/(tabs)/realtime/sessions/[sessionId]', params: { sessionId: session.session_id } })}
    style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
    <View style={styles.line}>
      <Text style={[styles.time, styles.expand]}>{start}</Text>
      <Text style={styles.caption}>{duration}</Text>
      <ChevronRight color={colors.muted} size={17} accessible={false} />
    </View>
    {info || device ? <View style={styles.line}>
      {device ? <Device color={colors.muted} size={15} accessible={false} /> : null}
      <Text numberOfLines={1} style={styles.caption}>{info || session.device_type}</Text>
    </View> : null}
    <View style={styles.line}>
      <Eye color={colors.accent} size={16} accessible={false} />
      <Text style={styles.count}>{views}</Text>
      <MousePointerClick color={colors.warning} size={16} accessible={false} />
      <Text style={styles.count}>{events}</Text>
      <Link2 color={colors.muted} size={15} accessible={false} />
      <Text numberOfLines={1} style={styles.caption}>{source}</Text>
    </View>
    <View style={styles.line}>
      <Text numberOfLines={1} style={styles.caption}>{session.entry_page || '—'}</Text>
      <ArrowRight color={colors.muted} size={14} accessible={false} />
      <Text numberOfLines={1} style={styles.caption}>{session.exit_page || '—'}</Text>
    </View>
  </Pressable>;
}

export function VisitorSessions({ resource, total, page, onChange, timeZone }: {
  resource: { data: RealtimeSession[] | null; loading: boolean; error: string; reload: () => unknown };
  total?: number | null; page: number; onChange: (page: number) => void; timeZone: string;
}) {
  const { language, text } = useLanguage();
  const count = total == null ? '' : ` · ${total.toLocaleString(language)}`;
  const hasMore = resource.data?.length === visitorSessionPageSize && (total == null || page * visitorSessionPageSize < total);
  return <VisitorSection title={text('Sessions', '会话') + count} icon={Files}
    accessory={<SessionPager page={page} hasMore={hasMore} onChange={onChange} />}>
    {resource.error || !resource.data?.length
      ? <SectionStatus resource={resource} empty={text('No sessions in this range.', '此时段暂无会话。')} />
      : resource.data.map(session => <VisitorSessionRow key={session.session_id} session={session} timeZone={timeZone} />)}
  </VisitorSection>;
}

const themedStyles = createThemedStyles(colors => ({
  row: { padding: spacing.md, gap: spacing.sm, backgroundColor: colors.secondarySurface, borderRadius: radii.control, borderCurve: 'continuous' },
  line: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  time: { ...typography.label, color: colors.text, fontWeight: '600', fontVariant: ['tabular-nums'] },
  expand: { flex: 1 },
  caption: { color: colors.muted, fontSize: 13, flexShrink: 1, fontVariant: ['tabular-nums'] },
  count: { ...typography.label, color: colors.text, fontWeight: '600', fontVariant: ['tabular-nums'], marginRight: spacing.xs },
}));
