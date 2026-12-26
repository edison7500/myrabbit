import { useLanguage } from '@/stores/language';
import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import { useEffect, useMemo, useState } from 'react';
import { TrendPlot } from './trend-plot';
import { TrendGestures, TrendZoom } from './trend-gestures';
import { trendOptions, type TrendWindow } from './trend-options';
import { Pressable, Text, View } from 'react-native';
import { buildAnalyticsQuery, type AnalyticsBucket, type AnalyticsDateRange } from '@/api/rybbit/date-range';
import type { TrafficPoint, OverviewMetric } from '@/api/rybbit/client';
import { formatMetricValue, metricLabels, metricLabelsZh } from '@/features/metrics/metric-format';
import { radii, spacing, typography } from '@/constants/theme';

const initialChartWidth = 320;
const defaultChartHeight = 132;
type TrendMetric = OverviewMetric;
export type TrendSeries = { metric: TrendMetric; label?: string; color?: string; fill?: boolean };

function chartClock(timeZone: string, now: Date) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  function localTime(date: Date) {
    const parts = formatter.formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value ?? '';
    return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`;
  }
  return {
    current: localTime(now),
    // SQL timestamps are wall-clock values in the analytics timezone; zoned ISO
    // timestamps represent instants and need conversion first.
    time: (value: string) => /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value)
      ? localTime(new Date(value.replace(' ', 'T')))
      : value.replace('T', ' '),
  };
}

export function chartElapsedCount(points: TrafficPoint[], bucket: AnalyticsBucket, timeZone: string, now = new Date()) {
  const clock = chartClock(timeZone, now);
  const precision = bucket === 'month' ? 7 : bucket === 'day' || bucket === 'week' ? 10 : bucket === 'hour' ? 13 : 16;
  const current = clock.current.slice(0, precision);
  const firstIncomplete = points.findIndex(point => clock.time(point.time).slice(0, precision) >= current);
  return firstIncomplete < 0 ? points.length : firstIncomplete;
}

export function dailyChartData(points: TrafficPoint[], previous: TrafficPoint[] | undefined, timeZone: string, now = new Date(), metric: TrendMetric = 'users') {
  const clock = chartClock(timeZone, now);
  const date = clock.current.slice(0, 10);
  const currentHour = Number(clock.current.slice(11, 13));
  const today = new Map(points.map(point => [clock.time(point.time).slice(0, 13), point]));
  const yesterday = new Map(previous?.map(point => [clock.time(point.time).slice(11, 13), point[metric]]));
  const hours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'));
  const hourlyValues = (metric: TrendMetric) => [0, ...hours.map(hour => today.get(`${date} ${hour}`)?.[metric] ?? 0)];
  // Plot each bucket at its END: the 21:00 bucket occupies 21:00–22:00.
  // The leading zero anchors midnight; future slots only reserve axis space.
  return {
    values: {
      users: hourlyValues('users'), pageviews: hourlyValues('pageviews'), sessions: hourlyValues('sessions'),
      pages_per_session: hourlyValues('pages_per_session'), bounce_rate: hourlyValues('bounce_rate'), session_duration: hourlyValues('session_duration'),
    },
    comparisonValues: [previous?.length ? 0 : null, ...hours.map(hour => yesterday.get(hour) ?? null)],
    elapsedCount: currentHour + 1,
  };
}

export function calendarChartPoints(points: TrafficPoint[], range: AnalyticsDateRange, timeZone: string, now = new Date()): TrafficPoint[] | null {
  if (range.preset !== 'this-week' && range.preset !== 'this-month') return null;
  const query = buildAnalyticsQuery(range, timeZone, now);
  const start = Date.parse(`${query.get('start_date')}T00:00:00Z`);
  const end = Date.parse(`${query.get('end_date')}T00:00:00Z`);
  const clock = chartClock(timeZone, now);
  const byDate = new Map(points.map(point => [clock.time(point.time).slice(0, 10), point]));
  // Advance calendar dates in UTC to keep one slot per local day across DST.
  // Future slots reserve axis space; chartElapsedCount keeps them out of paths.
  return Array.from({ length: Math.round((end - start) / 86_400_000) + 1 }, (_, index) => {
    const date = new Date(start + index * 86_400_000).toISOString().slice(0, 10);
    return { users: 0, pageviews: 0, ...byDate.get(date), time: `${date} 00:00:00` };
  });
}

function timeLabel(value: string, bucket: AnalyticsBucket) {
  if (bucket === 'minute' || bucket === 'hour') return value.slice(11, 16);
  if (bucket === 'month') return value.slice(0, 7);
  return value.slice(5, 10);
}

export function chartTickIndexes(length: number, maximumTicks = 5) {
  if (length <= 0) return [];
  const count = Math.min(length, maximumTicks);
  return Array.from({ length: count }, (_, index) => Math.round(index * (length - 1) / (count - 1 || 1)));
}

export function TrendChart({ points: sourcePoints, bucket, series, accessibilityLabel, height: requestedHeight = defaultChartHeight, availableHeight, comparisonValues, comparisonLabel, timeZone, dateRange, fullDay = false, comparisonPoints, interactive = false }: {
  points: TrafficPoint[];
  bucket: AnalyticsBucket;
  series: TrendSeries[];
  accessibilityLabel: string;
  height?: number;
  availableHeight?: number;
  comparisonValues?: (number | null)[];
  comparisonLabel?: string;
  timeZone?: string;
  dateRange?: AnalyticsDateRange;
  fullDay?: boolean;
  comparisonPoints?: TrafficPoint[];
  interactive?: boolean;
}) {
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const [width, setWidth] = useState(initialChartWidth);
  const [detailsHeight, setDetailsHeight] = useState(0);
  // Measure labels, legend and inspection content, including Dynamic Type and
  // the extra comparison row after selection, before allocating plot space.
  const height = availableHeight === undefined ? requestedHeight : Math.max(80, availableHeight - detailsHeight - spacing.sm);
  const [selection, setSelection] = useState<number | null>(null);
  const [zoomRange, setZoomRange] = useState<TrendWindow | null>(null);
  const [showTip, setShowTip] = useState(false);
  useEffect(() => {
    if (!showTip) return;
    const timer = setTimeout(() => setShowTip(false), 2400);
    return () => clearTimeout(timer);
  }, [selection, showTip]);

  // Keep date conversion and the ECharts model stable while scrubbing.
  const minute = Math.floor(new Date().getTime() / 60_000);
  const { points, day, count, elapsedCount, previousValues, lines } = useMemo(() => {
    const now = new Date(minute * 60_000);
    const calendar = dateRange && timeZone && bucket === 'day' ? calendarChartPoints(sourcePoints, dateRange, timeZone, now) : null;
    const points = calendar ?? sourcePoints;
    const day = (fullDay || dateRange?.preset === 'today') && timeZone && bucket === 'hour'
      ? dailyChartData(points, comparisonPoints, timeZone, now, series[0]?.metric) : null;
    const count = day ? 25 : points.length;
    const elapsedCount = day?.elapsedCount ?? (timeZone ? chartElapsedCount(points, bucket, timeZone, now) : points.length);
    const previous = day?.comparisonValues ?? comparisonValues;
    const previousValues = previous?.length === count && previous.some(value => value !== null) ? previous : undefined;
    const lines = series.map(item => ({
      ...item, color: item.color ?? (item.metric === 'pageviews' ? colors.chartSecondary : colors.accent),
      values: day?.values[item.metric] ?? points.map(point => point[item.metric] ?? 0),
    }));
    return { points, day, count, elapsedCount, previousValues, lines };
  }, [minute, dateRange, timeZone, bucket, sourcePoints, fullDay, comparisonPoints, series, comparisonValues, colors]);

  const zoomable = interactive && availableHeight !== undefined && count > 2;
  const last = Math.min(count - 1, elapsedCount);
  // At the right edge retain the segment into the current bucket, even
  // when most of today's axis is still in the future.
  const maxStart = Math.max(0, last - 1);
  const end = zoomable && zoomRange ? Math.min(zoomRange.end, count - 1) : count - 1;
  const start = zoomable && zoomRange ? Math.min(zoomRange.start, end - 1, maxStart) : 0;
  const zoom = zoomable ? {
    range: { start, end }, count, maxStart,
    onZoom: (next: TrendWindow) => {
      if (next.start === start && next.end === end) return;
      setZoomRange(next);
      setShowTip(false);
      setSelection(current => current !== null && current >= next.start && current <= next.end ? current : null);
    },
  } : undefined;
  const { option, maximum } = useMemo(() => trendOptions(lines, previousValues, elapsedCount, { start, end }, colors),
    [lines, previousValues, elapsedCount, start, end, colors]);
  const maximumTicks = Math.min(13, Math.max(2, Math.floor(width / 56)));
  const ticks = chartTickIndexes(end - start + 1, day && end - start === 24
    ? [13, 9, 7, 5, 4, 3, 2].find(value => value <= maximumTicks) : maximumTicks).map(i => i + start);
  const firstSelectable = Math.max(start, day ? 1 : 0);
  const lastSelectable = Math.min(end, last);
  const canInspect = interactive && lastSelectable >= firstSelectable;
  const selectedIndex = selection === null || !Number.isFinite(selection) || !canInspect ? null : Math.max(firstSelectable, Math.min(lastSelectable, selection));
  const selectedTime = selectedIndex === null ? '' : day
    ? `${String(selectedIndex - 1).padStart(2, '0')}:00–${String(selectedIndex).padStart(2, '0')}:00`
    : points[selectedIndex].time.replace('T', ' ').replace(/\.\d+Z$/, 'Z');
  const selectedSummary = selectedIndex === null ? '' : [
    selectedTime + (selectedIndex === elapsedCount ? text(' · In progress', ' · 统计中') : ''),
    ...lines.map(line => {
      const label = line.label ?? text(metricLabels[line.metric], metricLabelsZh[line.metric]);
      const value = formatMetricValue(line.values[selectedIndex], line.metric, language);
      return text(`${label}: ${value}`, `${label}：${value}`);
    }),
  ].join(text('. ', '。'));
  function moveSelection(direction: number) {
    setSelection(Math.max(firstSelectable, Math.min(lastSelectable, (selectedIndex ?? firstSelectable) + direction)));
  }
  const keyboardProps = process.env.EXPO_OS === 'web' ? {
    onKeyDown: (event: { key: string; preventDefault: () => void }) => {
      if (!canInspect) return;
      if (['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown'].includes(event.key)) {
        event.preventDefault();
        moveSelection(event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : -1);
      }
    },
  } : {};
  function inspect(x: number) {
    if (!Number.isFinite(x)) return;
    setSelection(Math.max(firstSelectable, Math.min(lastSelectable, start + Math.round(x / width * (end - start)))));
    setShowTip(true);
  }
  const cursor = selectedIndex === null || start === end ? width / 2 : width * (selectedIndex - start) / (end - start);
  const comparison = selectedIndex !== null && previousValues?.[selectedIndex] != null && comparisonLabel
    ? `${comparisonLabel}: ${formatMetricValue(previousValues[selectedIndex], series[0].metric, language)}` : null;
  const drawing = <View pointerEvents="none" aria-hidden style={{ height }}>
    {count > 0 ? <TrendPlot width={width} height={height} option={option} /> : null}
    {selectedIndex !== null ? <>
      <View style={[styles.cursor, { left: cursor }]} />
      {lines.map(line => <View key={line.metric} style={[styles.marker, { backgroundColor: line.color, left: cursor - 5,
        top: height - 13 - line.values[selectedIndex] / maximum * (height - 16) }]} />)}
      {showTip ? <View style={[styles.tip, cursor > width / 2 ? { left: 4 } : { right: 4 }]}>
        <Text numberOfLines={3} style={styles.inspectionText}>{selectedSummary}</Text>
        {comparison ? <Text numberOfLines={1} style={styles.axisText}>{comparison}</Text> : null}
      </View> : null}
    </> : null}
  </View>;
  return <View {...keyboardProps} style={styles.chart}
    onLayout={event => setWidth(Math.max(1, event.nativeEvent.layout.width))}>
    {canInspect ? <TrendGestures width={width} onInspect={inspect} zoom={zoom}>
      <Pressable accessibilityRole="adjustable" accessibilityLabel={accessibilityLabel}
        accessibilityHint={process.env.EXPO_OS === 'web' ? text('Click the chart or use arrow keys to inspect a time bucket.', '点击图表或使用方向键查看时段。') : text('Tap the chart to inspect a time bucket. Swipe up or down to move between buckets.', '轻点图表查看时段。向上或向下滑动切换时段。')}
        accessibilityValue={{ min: firstSelectable, max: lastSelectable, now: selectedIndex ?? firstSelectable, text: selectedSummary || text('Choose a time bucket', '选择时段') }}
        aria-valuemin={firstSelectable} aria-valuemax={lastSelectable} aria-valuenow={selectedIndex ?? firstSelectable}
        aria-valuetext={selectedSummary || text('Choose a time bucket', '选择时段')}
        accessibilityActions={[{ name: 'increment', label: text('Next time bucket', '下一个时段') }, { name: 'decrement', label: text('Previous time bucket', '上一个时段') }]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === 'increment' || nativeEvent.actionName === 'decrement') {
            moveSelection(nativeEvent.actionName === 'increment' ? 1 : -1);
          }
        }}
        onPress={event => {
          // Web click/keyboard activation does not supply RN's locationX.
          // SVG ignores pointer events so offsetX uses the chart's own bounds.
          const nativeEvent = event.nativeEvent as { locationX?: number; offsetX?: number };
          const x = nativeEvent.locationX ?? nativeEvent.offsetX;
          if (typeof x === 'number' && Number.isFinite(x)) inspect(x);
          else setSelection(selectedIndex ?? firstSelectable);
        }}>
        {drawing}
      </Pressable>
    </TrendGestures> : <View accessibilityRole="image" accessibilityLabel={accessibilityLabel}>{drawing}</View>}
    <View style={styles.details} onLayout={event => setDetailsHeight(event.nativeEvent.layout.height)}>
      <View style={styles.axis}>{ticks.map(index => <Text key={index} style={styles.axisText}>{day ? `${String(index).padStart(2, '0')}:00` : timeLabel(points[index].time, bucket)}</Text>)}</View>
      {comparisonLabel && previousValues ? <View style={styles.legend}>
        <View style={[styles.legendSolid, { borderColor: lines[0]?.color }]} /><Text style={styles.legendText}>{text('Today', '今天')}</Text>
        <View style={styles.legendPrevious} /><Text style={styles.legendText}>{comparisonLabel}</Text>
      </View> : null}
      {canInspect ? <View style={styles.inspection}>
        <Text accessibilityLiveRegion="polite" style={styles.inspectionText}>{selectedSummary || text('Tap the chart or drag to inspect a time bucket', '轻点或横向滑动图表查看时段')}</Text>
        {comparison ? <Text style={styles.axisText}>{comparison}</Text> : null}
      </View> : null}
      {zoom ? <TrendZoom {...zoom} selected={selectedIndex} /> : null}
    </View>
  </View>;
}

export const trafficSeries: TrendSeries[] = [
  { metric: 'pageviews' },
  { metric: 'users', fill: true },
];
export const visitorsSeries: TrendSeries[] = [{ metric: 'users', fill: true }];

const themedStyles = createThemedStyles(colors => ({
  chart: { gap: spacing.sm },
  cursor: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: colors.muted, opacity: 0.65 },
  marker: { position: 'absolute', width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: colors.surface },
  tip: { position: 'absolute', top: 4, maxWidth: '68%', maxHeight: '95%', overflow: 'hidden', padding: spacing.sm,
    borderWidth: 1, borderColor: colors.border, borderRadius: radii.control, backgroundColor: colors.glass },
  details: { gap: spacing.sm },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
  axisText: { color: colors.muted, fontSize: 11, fontVariant: ['tabular-nums'] },
  legend: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  legendSolid: { width: 22, borderTopWidth: 2, borderColor: colors.accent },
  legendPrevious: { width: 22, borderTopWidth: 2, borderColor: colors.chartComparison, opacity: 0.55 },
  legendText: { color: colors.muted, fontSize: 12 },
  inspection: { minHeight: 44, gap: spacing.xs, backgroundColor: colors.secondarySurface, borderRadius: radii.control, padding: spacing.md },
  inspectionText: { ...typography.caption, color: colors.text, fontVariant: ['tabular-nums'] },
}));
