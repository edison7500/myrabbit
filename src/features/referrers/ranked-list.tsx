import { useLanguage } from '@/stores/language';
import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import {
  Bell, Bot, Briefcase, Calendar, CircleHelp, CornerDownRight, DollarSign, ExternalLink, FileQuestion, FileText, Handshake,
  Headphones, Link2, Mail, Megaphone, MessageSquare, Monitor, Network, Newspaper, Search, ShoppingCart, Users, Video,
  type LucideIcon,
} from 'lucide-react-native';
import type { ReactElement, ReactNode } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';

import type { AcquisitionDimension, BreakdownItem } from '@/api/rybbit/breakdown';
import { AnalyticsItemIcon } from '@/components/analytics-item-icon';
import { layout, radii, spacing } from '@/constants/theme';

type Props = {
  items: readonly BreakdownItem[];
  dimension?: AcquisitionDimension;
  serverUrl?: string | null;
  getLabel: (item: BreakdownItem) => string;
  header: ReactElement;
  empty: ReactElement | null;
  footer: ReactElement | null;
  refreshing: boolean;
  onRefresh: () => void;
  onEndReached: () => void;
  onSelect?: (value: string) => void;
};

const channels = new Map<string, readonly [string, string, LucideIcon]>([
  ['direct', ['Direct', '直接访问', Link2]],
  ['internal', ['Internal', '站内流量', CornerDownRight]],
  ['organic search', ['Organic Search', '自然搜索', Search]],
  ['organic social', ['Organic Social', '自然社交', Users]],
  ['referral', ['Referral', '引荐', ExternalLink]],
  ['email', ['Email', '电子邮件', Mail]],
  ['paid search', ['Paid Search', '付费搜索', Search]],
  ['paid social', ['Paid Social', '付费社交', Users]],
  ['paid unknown', ['Paid Unknown', '未知付费渠道', DollarSign]],
  ['display', ['Display', '展示广告', Monitor]],
  ['organic video', ['Organic Video', '自然视频', Video]],
  ['paid video', ['Paid Video', '付费视频', Video]],
  ['affiliate', ['Affiliate', '联盟营销', Handshake]],
  ['content', ['Content', '内容', FileText]],
  ['organic shopping', ['Organic Shopping', '自然购物', ShoppingCart]],
  ['paid shopping', ['Paid Shopping', '付费购物', ShoppingCart]],
  ['event', ['Event', '活动', Calendar]],
  ['audio', ['Audio', '音频', Headphones]],
  ['paid audio', ['Paid Audio', '付费音频', Headphones]],
  ['influencer', ['Influencer', '达人推广', Megaphone]],
  ['paid influencer', ['Paid Influencer', '付费达人推广', Megaphone]],
  ['push', ['Push', '推送通知', Bell]],
  ['sms', ['SMS', '短信', MessageSquare]],
  ['news', ['News', '新闻', Newspaper]],
  ['productivity', ['Productivity', '效率工具', Briefcase]],
  ['cross network', ['Cross-Network', '跨网络', Network]],
  ['ai', ['AI', 'AI', Bot]],
  ['paid ai', ['Paid AI', '付费 AI', Bot]],
  ['unknown', ['Unknown', '未知', CircleHelp]],
]);

export function RankedRow({ item, label, dimension = 'referrer', ratio, serverUrl, onSelect }: {
  item: BreakdownItem; label: string; dimension?: AcquisitionDimension; ratio: number; serverUrl?: string | null; onSelect?: (value: string) => void;
}) {
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { language, text } = useLanguage();
  const channelKey = dimension === 'channel' ? item.value.trim().toLowerCase().replace(/[\s_-]+/gu, ' ') : '';
  const channel = dimension === 'channel' ? channels.get(channelKey || 'unknown') : undefined;
  const ChannelIcon = channel?.[2] ?? FileQuestion;
  const displayLabel = channel ? text(channel[0], channel[1]) : label;
  const count = item.count.toLocaleString(language === 'zh-Hans' ? language : undefined);
  const countLabel = text(`${count} sessions`, `${count} 次会话`);
  const barWidth = Math.min(100, item.percentage * ratio);
  const Container = onSelect ? Pressable : View;
  return <Container accessible accessibilityRole={onSelect ? 'button' : undefined} accessibilityHint={onSelect ? text('Filter analytics by this source', '按此来源筛选分析数据') : undefined}
    onPress={onSelect ? () => onSelect(item.value) : undefined} accessibilityLabel={text(`${displayLabel}, ${countLabel}`, `${displayLabel}，${countLabel}`)} style={styles.row}>
    <View style={styles.rowContent}>
      {dimension === 'referrer' ? <AnalyticsItemIcon kind="referrer" value={item.value} serverUrl={serverUrl} />
        : dimension === 'channel' ? <View accessible={false} aria-hidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={styles.channelIcon}>
          <ChannelIcon size={17} strokeWidth={1.8} color={colors.accent} accessible={false} />
        </View> : null}
      <Text selectable={!onSelect} numberOfLines={2} style={styles.label}>{displayLabel}</Text>
      <Text selectable={!onSelect} accessibilityLabel={countLabel} style={styles.count}>{count}</Text>
    </View>
    <View accessible={false} style={styles.barTrack}>
      <View accessible={false} style={[styles.bar, { width: `${barWidth}%` }]} />
    </View>
  </Container>;
}

export function RankedList({ items, dimension = 'referrer', serverUrl, getLabel, header, empty, footer, refreshing, onRefresh, onEndReached, onSelect }: Props) {
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  const ratio = items[0]?.percentage ? 100 / items[0].percentage : 1;
  return <FlatList
    data={items}
    keyExtractor={item => item.value}
    renderItem={({ item }) => <RankedRow item={item} label={getLabel(item)} dimension={dimension} ratio={ratio} serverUrl={serverUrl} onSelect={onSelect} />}
    ItemSeparatorComponent={() => <View style={styles.separator} />}
    ListHeaderComponent={header}
    ListEmptyComponent={empty}
    ListFooterComponent={footer}
    refreshing={refreshing}
    onRefresh={onRefresh}
    onEndReached={onEndReached}
    onEndReachedThreshold={0.35}
    alwaysBounceVertical
    contentInsetAdjustmentBehavior="automatic"
    contentContainerStyle={styles.content}
  />;
}

export function RankedListMessage({ children }: { children: ReactNode }) {
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  return <Text selectable style={styles.message}>{children}</Text>;
}

const themedStyles = createThemedStyles(colors => ({
  content: { flexGrow: 1, width: '100%', maxWidth: layout.contentWidth, alignSelf: 'center', padding: layout.screenPadding, paddingBottom: 36 },
  row: { minHeight: 64, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radii.card, borderCurve: 'continuous',
    backgroundColor: colors.surface, gap: 9 },
  rowContent: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  channelIcon: { width: 28, height: 28, flexShrink: 0, borderRadius: radii.sm, borderCurve: 'continuous',
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSurface },
  barTrack: { height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: colors.accentSurface },
  bar: { height: '100%', borderRadius: 2, backgroundColor: colors.accent },
  label: { flex: 1, minWidth: 0, color: colors.text, fontSize: 15, lineHeight: 20, fontWeight: '500' },
  count: { color: colors.text, fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
  separator: { height: spacing.md },
  message: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center' },
}));
