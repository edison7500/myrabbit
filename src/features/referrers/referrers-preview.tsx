import { useLanguage } from '@/stores/language';
import { localizeError } from '@/localization/errors';
import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import { Link2 } from 'lucide-react-native';
import { Pressable, Text, View } from 'react-native';
import type { AcquisitionDimension, BreakdownPage } from '@/api/rybbit/breakdown';
import { LoadingSkeleton } from '@/components/loading-skeleton';

import { SectionHeading } from '@/components/analytics-ui';
import { AcquisitionTabs, acquisitionScopeLabels, type UtmDimension } from './acquisition-tabs';
import { RankedRow } from './ranked-list';

export function ReferrersHeading({ dimension = 'referrer', onOpen }: { dimension?: AcquisitionDimension; onOpen: () => void }) {
  const { text } = useLanguage();
  const [scope, scopeZh] = acquisitionScopeLabels(dimension);
  return <SectionHeading title={text('Referrers', '引荐来源')} icon={Link2} accessibilityLabel={text(`See all ${scope}`, `查看全部${scopeZh}`)} onPress={onOpen} />;
}

export function ReferrersPreview({ page, serverUrl, dimension = 'referrer', utmDimension, loading, error, onRetry, onOpen, showHeader = true, onSelect, onDimensionChange }: {
  page: BreakdownPage | null;
  serverUrl?: string | null;
  dimension?: AcquisitionDimension;
  utmDimension?: UtmDimension;
  loading: boolean;
  error: string;
  onRetry: () => void;
  onOpen: () => void;
  showHeader?: boolean;
  onSelect?: (value: string) => void;
  onDimensionChange?: (dimension: AcquisitionDimension) => void;
}) {
  const { language, text } = useLanguage();
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  const items = page?.items.slice(0, 5) ?? [];
  const ratio = items[0]?.percentage ? 100 / items[0].percentage : 1;
  const [scope, scopeZh] = acquisitionScopeLabels(dimension);
  return <View style={styles.section}>
    {showHeader ? <ReferrersHeading dimension={dimension} onOpen={onOpen} /> : null}
    {onDimensionChange ? <AcquisitionTabs dimension={dimension} utmDimension={utmDimension} onDimensionChange={onDimensionChange} />
      : <Text style={styles.description}>{text('Where sessions came from', '会话的来源')}</Text>}
    {loading && !page ? <LoadingSkeleton variant="list" label={text(`Loading ${scope} preview`, `正在加载${scopeZh}预览`)} /> : null}
    {error ? <View style={styles.state}>
      <Text accessibilityRole="alert" style={styles.stateText}>{localizeError(error, language)}</Text>
      <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}><Text style={styles.retryText}>{text(`Try ${scope} again`, `重新加载${scopeZh}`)}</Text></Pressable>
    </View> : null}
    {!loading && !error && page && items.length === 0 ? <Text style={styles.stateText}>{dimension === 'referrer'
      ? text('No attributed referrers for this range.', '此日期范围内暂无可归因的引荐来源。')
      : text(`No ${scope} data for this range.`, `此日期范围内暂无${scopeZh}数据。`)}</Text> : null}
    {items.length ? <View style={styles.rows}>
      {items.map(item => <RankedRow key={item.value} item={item} label={item.value} dimension={dimension} ratio={ratio} serverUrl={serverUrl} onSelect={onSelect} />)}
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
