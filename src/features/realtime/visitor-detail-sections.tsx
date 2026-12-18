import { Host, Slider } from '@expo/ui';
import {
  CalendarCheck, CalendarDays, ChevronRight, Clock, ExternalLink, Eye, Files, Globe,
  Link2, MapPin, MousePointerClick, Route, type LucideIcon,
} from 'lucide-react-native';
import { type PropsWithChildren, type ReactNode } from 'react';
import { Linking, Pressable, Text, useWindowDimensions, View } from 'react-native';
import type { RealtimeSession } from '@/api/rybbit/realtime';
import type { RealtimeVisitor } from '@/api/rybbit/realtime-visitor';
import { Surface } from '@/components/analytics-ui';
import { ErrorState, LoadingState } from '@/components/content-state';
import { createThemedStyles } from '@/constants/themed-styles';
import { radii, spacing, typography } from '@/constants/theme';
import { localizeError } from '@/localization/errors';
import { useLanguage } from '@/stores/language';
import { useTheme } from '@/stores/theme';
import { referrerLabel, sessionDuration } from './session-presentation';
import { activityWeeks, relativeVisitTime, trackedPageUrl } from './visitor-detail-presentation';

export function VisitorSection({ title, icon: Icon, children, accessory }: PropsWithChildren<{ title: string; icon: LucideIcon; accessory?: ReactNode }>) {
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  return <Surface style={styles.panel}>
    <View style={styles.sectionHeader}>
      <Icon size={19} strokeWidth={1.8} color={colors.accent} accessible={false} />
      <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
      {accessory}
    </View>
    {children}
  </Surface>;
}

export function VisitorStats({ profile, session, now, timeZone, onSessionsPress }: {
  profile?: RealtimeVisitor | null;
  session?: RealtimeSession;
  onSessionsPress?: () => void;
  now: number;
  timeZone: string;
}) {
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { fontScale } = useWindowDimensions();
  const format = (value: number | null | undefined) => value == null ? '—' : value.toLocaleString(language);
  const first = profile?.first_seen ?? session?.session_start ?? null;
  const last = profile?.last_seen ?? session?.session_end ?? null;
  const dateLabel = (value: string | null) => value ? new Date(value).toLocaleString(language, {
    dateStyle: 'medium', timeStyle: 'short', timeZone,
  }) : '—';
  const metrics = [
    { label: text('Sessions', '会话数'), icon: Files, open: onSessionsPress, value: format(profile?.sessions ?? (session ? 1 : null)) },
    { label: text('Pageviews', '浏览量'), icon: Eye, value: format(profile?.pageviews ?? session?.pageviews), color: colors.accent },
    { label: text('Events', '事件数'), icon: MousePointerClick, value: format(profile?.events ?? session?.events), color: colors.warning },
    { label: text('Avg. duration', '平均时长'), icon: Clock, value: sessionDuration(profile?.duration ?? session?.session_duration ?? null, language) },
    { label: text('First seen', '首次访问'), icon: CalendarDays, value: relativeVisitTime(first, now, language), detail: dateLabel(first) },
    { label: text('Last seen', '最近访问'), icon: CalendarCheck, value: relativeVisitTime(last, now, language), detail: dateLabel(last) },
  ];
  return <View style={styles.stats}>
    {metrics.map(({ label, icon: Icon, value, color, detail, open }) => {
      const style = [styles.stat, fontScale > 1.45 && styles.fullWidth];
      const content = <>
        <View style={styles.statLabel}>
          <Icon size={16} strokeWidth={1.8} color={color ?? colors.muted} accessible={false} />
          <Text style={styles.caption}>{label}</Text>
          {open ? <ChevronRight size={16} color={colors.accent} accessible={false} style={{ marginLeft: 'auto' }} /> : null}
        </View>
        <Text selectable={!open} style={styles.statValue}>{value}</Text>
        {detail && detail !== '—' ? <Text selectable style={styles.caption}>{detail}</Text> : null}
      </>;
      return open ? <Pressable key={label} accessibilityRole="button" onPress={open}
        accessibilityLabel={text(`View sessions, ${value}`, `查看会话，${value}`)}
        style={({ pressed }) => [style, pressed && { opacity: 0.6 }]}>{content}</Pressable>
        : <View key={label} style={style}>{content}</View>;
    })}
  </View>;
}

export function Rows({ rows }: { rows: readonly (readonly [string, string | undefined])[] }) {
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  return <View>
    {rows.map(([label, value], index) => <View key={label} style={[styles.detailRow, index > 0 && styles.divider]}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text selectable style={styles.detailValue}>{value || '—'}</Text>
    </View>)}
  </View>;
}

function displayCode(value: string, type: 'language' | 'region', locale: string) {
  if (!value) return '—';
  try {
    return new Intl.DisplayNames(locale, { type }).of(value.replaceAll('_', '-')) ?? value;
  } catch {
    return value;
  }
}

export function VisitorMetadata({ profile, session }: { profile?: RealtimeVisitor | null; session?: RealtimeSession }) {
  const { language, text } = useLanguage();
  const referrer = profile ? profile.first_referrer : session?.referrer;
  const channel = profile?.first_channel || session?.channel || (referrer ? referrerLabel(referrer, language) : profile || session ? text('Direct', '直接访问') : '');
  const screen = profile ?? session;
  const country = profile?.country || session?.country || '';
  const device = profile?.device_type || session?.device_type;
  const deviceLabel = device === 'desktop' ? text('Desktop', '桌面设备') : device === 'mobile' ? text('Mobile', '手机') : device === 'tablet' ? text('Tablet', '平板电脑') : device;
  const acquisition: [string, string | undefined][] = [
    [text('Channel', '渠道'), channel],
    [text('Referrer', '引荐来源'), referrer],
    [text('Landing page', '入口页'), profile?.first_entry_page || session?.entry_page],
  ];
  if (profile?.first_utm_source) acquisition.push([text('UTM source', 'UTM 来源'), profile.first_utm_source]);
  if (profile?.first_utm_medium) acquisition.push([text('UTM medium', 'UTM 媒介'), profile.first_utm_medium]);
  if (profile?.first_utm_campaign) acquisition.push([text('UTM campaign', 'UTM 广告系列'), profile.first_utm_campaign]);
  if (profile?.first_utm_content) acquisition.push([text('UTM content', 'UTM 内容'), profile.first_utm_content]);
  if (profile?.first_utm_term) acquisition.push([text('UTM term', 'UTM 字词'), profile.first_utm_term]);
  if (!profile && session?.exit_page) acquisition.push([text('Latest page', '最后浏览页'), session.exit_page]);
  const version = (name?: string, value?: string) => name ? [name, value && `v${value}`].filter(Boolean).join(' ') : undefined;
  return <>
    <VisitorSection title={text('Acquisition', '流量来源')} icon={Link2}><Rows rows={acquisition} /></VisitorSection>
    <VisitorSection title={text('Location & device', '位置与设备')} icon={MapPin}><Rows rows={[
      [text('Country', '国家或地区'), displayCode(country, 'region', language)],
      [text('Region', '区域'), [profile?.city || session?.city, profile?.region || session?.region].filter(Boolean).join(', ')],
      [text('Language', '语言'), displayCode(screen?.language || '', 'language', language)],
      [text('Device', '设备'), deviceLabel],
      [text('Browser', '浏览器'), version(profile?.browser || session?.browser, screen?.browser_version)],
      [text('OS', '操作系统'), version(profile?.operating_system || session?.operating_system, screen?.operating_system_version)],
      [text('Screen', '屏幕分辨率'), screen?.screen_width && screen.screen_height ? `${screen.screen_width} × ${screen.screen_height}` : undefined],
    ]} /></VisitorSection>
  </>;
}

type Resource<T> = { data: T | null; loading: boolean; error: string; reload: () => unknown };
export function SectionStatus({ resource, empty }: { resource: Resource<unknown>; empty: string }) {
  const { language, text } = useLanguage();
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  if (resource.error) return <ErrorState message={localizeError(resource.error, language)} onRetry={resource.reload} />;
  if (resource.loading) return <LoadingState message={text('Loading visitor data…', '正在加载访客数据…')} />;
  return <Text style={styles.empty}>{empty}</Text>;
}

type Ranking = { name: string; count: number; hostname?: string };
export function VisitorRankings({ tab, onTabChange, resource, domain }: {
  tab: 'pages' | 'events';
  onTabChange: (tab: 'pages' | 'events') => void;
  resource: Resource<Ranking[]>;
  domain: string;
}) {
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const [label, unit, empty] = tab === 'pages'
    ? [text('Top Pages', '热门页面'), text('Sessions', '会话数'), text('No pages in this range.', '此时段暂无页面访问。')]
    : [text('Events', '事件'), text('Count', '次数'), text('No events in this range.', '此时段暂无事件。')];
  const max = resource.data?.reduce((largest, item) => Math.max(largest, item.count), 1) ?? 1;
  return <VisitorSection title={text('Pages & events', '页面与事件')} icon={Globe}>
    <View accessibilityRole="tablist" style={styles.tabs}>
      {(['pages', 'events'] as const).map(key => <Pressable key={key} accessibilityRole="tab"
        accessibilityState={{ selected: tab === key }} onPress={() => onTabChange(key)} style={[styles.tab, tab === key && styles.tabActive]}>
        <Text style={tab === key ? styles.tabLabelActive : styles.tabLabel}>{key === 'pages' ? text('Top Pages', '热门页面') : text('Events', '事件')}</Text>
      </Pressable>)}
    </View>
    {resource.error || !resource.data?.length ? <SectionStatus resource={resource} empty={empty} /> : <View style={styles.panel}>
      <View style={styles.split}><Text style={styles.caption}>{label}</Text><Text style={styles.caption}>{unit}</Text></View>
      {resource.data.map(({ name, count, hostname }, index) => {
        const url = tab === 'pages' ? trackedPageUrl(name, hostname || domain) : null;
        const label = name || '—';
        return <View key={`${name}-${index}`} style={styles.rank}>
          <View style={[styles.rankBar, { width: `${count / max * 100}%` }]} />
          {url ? <Pressable accessibilityRole="link" accessibilityLabel={text(`Open ${label}`, `打开 ${label}`)}
            onPress={() => { void Linking.openURL(url).catch(() => {}); }} style={styles.rankLink}>
            <Text style={styles.rankName}>{label}</Text>
            <ExternalLink size={15} color={colors.accent} accessible={false} />
          </Pressable> : <Text selectable style={styles.rankName}>{label}</Text>}
          <Text selectable style={styles.number}>{count.toLocaleString(language)}</Text>
        </View>;
      })}
    </View>}
  </VisitorSection>;
}

export function VisitorJourneys({ resource, steps, onStepsChange }: {
  resource: Resource<{ path: string[]; count: number; percentage: number }[]>;
  steps: number;
  onStepsChange: (steps: number) => void;
}) {
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  return <VisitorSection title={text('Journeys', '访问路径')} icon={Route}>
    <View style={styles.sliderRow}>
      <Text style={styles.caption}>{text(`${steps} steps`, `${steps} 步`)}</Text>
      <Host matchContents={{ vertical: true }} colorScheme={scheme} seedColor={colors.accent} style={styles.sliderHost}>
        <Slider min={2} max={6} step={1} value={steps} onValueChange={onStepsChange} testID="journey-steps" />
      </Host>
    </View>
    {resource.error || !resource.data?.length
      ? <SectionStatus resource={resource} empty={text('No journeys in this range.', '此时段暂无访问路径。')} />
      : resource.data.map(({ path, count, percentage }, index) => <View key={`${path.join('→')}-${index}`} style={[styles.journey, index > 0 && styles.divider]}>
        <View style={styles.split}>
          <Text style={styles.caption}>{text(`${count.toLocaleString(language)} sessions`, `${count.toLocaleString(language)} 次会话`)}</Text>
          <Text style={styles.number}>{percentage.toLocaleString(language, { maximumFractionDigits: 1 })}%</Text>
        </View>
        {path.map((page, step) => <View key={step} style={styles.journeyStep}>
          <Text style={styles.stepIndex}>{step + 1}</Text><Text selectable style={styles.rankName}>{page}</Text>
        </View>)}
      </View>)}
  </VisitorSection>;
}

export function VisitorActivity({ resource, timeZone, onDateSelect }: {
  resource: Resource<{ date: string; sessions: number }[]>;
  timeZone: string;
  onDateSelect: (date: string) => void;
}) {
  const { language, text } = useLanguage();
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  const weeks = activityWeeks(timeZone);
  const activity = new Map(resource.data?.map(entry => [entry.date, entry.sessions]));
  const levels = resource.data?.reduce((highest, entry) => Math.max(highest, entry.sessions), 1) ?? 1;
  const dayLabel = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' });
  const monthLabel = new Intl.DateTimeFormat(language, { month: 'short', timeZone: 'UTC' });
  return <VisitorSection title={text('Activity Calendar', '活动日历')} icon={CalendarDays}>
    <Text style={styles.caption}>{text('Last 4 months', '最近 4 个月')}</Text>
    {resource.error || !resource.data ? <SectionStatus resource={resource} empty={text('No activity recorded.', '暂无活动记录。')} /> : <>
      <View style={styles.calendar}>
        {weeks.map(({ monday, days, month, start, end }) => <View key={monday} style={styles.week}>
          <View style={styles.monthCell}>{month ? <Text numberOfLines={1} style={styles.month}>
            {monthLabel.format(new Date(`${month}T00:00:00Z`))}
          </Text> : null}</View>
          {days.map(date => {
            const count = activity.get(date) ?? 0;
            const inside = date >= start && date <= end;
            return <View key={date} style={[styles.day, !inside && styles.outside, count > 0 && inside && [
              styles.activeDay, { opacity: 0.4 + (count / levels) * 0.6 },
            ]]} />;
          })}
        </View>)}
      </View>
      <View style={styles.activeDays}>
        {weeks.flatMap(({ days, start, end }) => days.filter(day => day >= start && day <= end && (activity.get(day) ?? 0) > 0))
          .slice(-7).reverse().map(date => <Pressable key={date} accessibilityRole="button" onPress={() => onDateSelect(date)}
            style={styles.activeDate} accessibilityLabel={text(`View visits on ${dayLabel.format(new Date(date))}`, `查看 ${dayLabel.format(new Date(date))} 的访问`)}>
            <Text style={styles.activeDateLabel}>{dayLabel.format(new Date(date))}</Text>
            <Text style={styles.number}>{activity.get(date)}</Text>
          </Pressable>)}
      </View>
    </>}
  </VisitorSection>;
}

const themedStyles = createThemedStyles(colors => ({
  panel: { gap: spacing.md },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  sectionTitle: { ...typography.section, color: colors.text, flex: 1 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stat: { flexBasis: '46%', flexGrow: 1, backgroundColor: colors.surface, borderRadius: radii.card,
    borderCurve: 'continuous', padding: spacing.md, gap: spacing.sm },
  fullWidth: { flexBasis: '100%' },
  statLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  statValue: { color: colors.text, fontSize: 19, fontWeight: '700', fontVariant: ['tabular-nums'] },
  caption: { color: colors.muted, fontSize: 13, lineHeight: 18, flexShrink: 1 },
  detailRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingVertical: spacing.sm, gap: spacing.md },
  divider: { borderTopColor: colors.border, borderTopWidth: 1 },
  detailLabel: { color: colors.muted, fontSize: 14, flexShrink: 1 },
  detailValue: { color: colors.text, fontSize: 14, textAlign: 'right', flexShrink: 1 },
  tabs: { flexDirection: 'row', gap: spacing.xs, padding: spacing.xs, borderRadius: radii.control, borderCurve: 'continuous', backgroundColor: colors.secondarySurface },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.sm },
  tabActive: { backgroundColor: colors.surface },
  tabLabel: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  tabLabelActive: { color: colors.text, fontSize: 14, fontWeight: '700' },
  split: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  rank: { minHeight: 44, overflow: 'hidden', paddingHorizontal: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radii.sm, backgroundColor: colors.secondarySurface },
  rankBar: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: colors.accentSurface },
  rankName: { color: colors.text, fontSize: 14, flex: 1 },
  rankLink: { minHeight: 44, flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  number: { color: colors.text, fontSize: 14, fontVariant: ['tabular-nums'] },
  sliderRow: { minHeight: 44, alignItems: 'center', flexDirection: 'row', gap: spacing.lg },
  sliderHost: { flex: 1 },
  journey: { gap: spacing.xs, paddingTop: spacing.md },
  journeyStep: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 33 },
  stepIndex: { width: 24, textAlign: 'center', color: colors.accent, fontSize: 14, fontVariant: ['tabular-nums'] },
  empty: { color: colors.muted, fontSize: 14, textAlign: 'center', paddingVertical: spacing.lg },
  calendar: { flexDirection: 'row', gap: 3 },
  week: { flex: 1, minWidth: 0, gap: 3 },
  day: { aspectRatio: 1, borderRadius: 3, backgroundColor: colors.secondarySurface },
  outside: { backgroundColor: 'transparent' },
  activeDay: { backgroundColor: colors.positive },
  monthCell: { height: 23, justifyContent: 'center' },
  month: { width: 50, color: colors.muted, fontSize: 11 },
  activeDays: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  activeDate: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, paddingHorizontal: spacing.sm, borderRadius: radii.sm, backgroundColor: colors.secondarySurface },
  activeDateLabel: { color: colors.accent, fontSize: 13 },
}));
