import { useLanguage } from '@/stores/language';
import { localizeError } from '@/localization/errors';
import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import { Link2 } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';
import type { BreakdownPage } from '@/api/rybbit/breakdown';
import { LoadingSkeleton } from '@/components/loading-skeleton';

import { SectionHeading } from '@/components/analytics-ui';
import { RankedRow } from './ranked-list';

export function ReferrersHeading({ onOpen }: { onOpen: () => void }) {
  const { text } = useLanguage();
  return <SectionHeading title={text('Referrers', '引荐来源')} icon={Link2} accessibilityLabel={text('See all referrers', '查看全部引荐来源')} onPress={onOpen} />;
}

export function ReferrersPreview({ page, loading, error, onRetry, onOpen, showHeader = true, onSelect }: {
  page: BreakdownPage | null;
  loading: boolean;
  error: string;
  onRetry: () => void;
  onOpen: () => void;
  showHeader?: boolean;
  onSelect?: (value: string) => void;
}) {
  const { language, text } = useLanguage();
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  const items = page?.items.slice(0, 5) ?? [];
  const ratio = items[0]?.percentage ? 100 / items[0].percentage : 1;
  return <View style={styles.section}>
    {showHeader ? <ReferrersHeading onOpen={onOpen} /> : null}
    <Text style={styles.description}>{text('Where sessions came from', '会话的来源')}</Text>
    {loading && !page ? <LoadingSkeleton variant="list" label={text('Loading referrers preview', '正在加载引荐来源预览')} /> : null}
    {error ? <View style={styles.state}>
      <Text accessibilityRole="alert" style={styles.stateText}>{localizeError(error, language)}</Text>
      <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}><Text style={styles.retryText}>{text('Try referrers again', '重新加载引荐来源')}</Text></Pressable>
    </View> : null}
    {!loading && !error && page && items.length === 0 ? <Text style={styles.stateText}>{text('No attributed referrers for this range.', '此日期范围内暂无可归因的引荐来源。')}</Text> : null}
    {items.length ? <View style={styles.rows}>
      {items.map(item => <RankedRow key={item.value} item={item} label={item.value} ratio={ratio} onSelect={onSelect} />)}
    </View> : null}
  </View>;
}

const themedStyles = createThemedStyles(colors => ({
  section: { gap: 12 },
  description: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  rows: { gap: 10 },
  state: { minHeight: 80, alignItems: 'center', justifyContent: 'center', gap: 4 },
  stateText: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14 },
  retryText: { color: colors.accent, fontSize: 14, fontWeight: '600' },
}));
