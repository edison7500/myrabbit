import type { LineSeriesOption } from 'echarts/charts';
import type { GridComponentOption } from 'echarts/components';
import { color as chartColor, type ComposeOption } from 'echarts/core';
import type { ThemeColors } from '@/constants/theme';

export type TrendOption = ComposeOption<LineSeriesOption | GridComponentOption>;
export type TrendWindow = { start: number; end: number };

export function zoomWindow(range: TrendWindow, scale: number, anchor: number, focus: number, count: number, maxStart: number): TrendWindow {
  const span = range.end - range.start;
  const nextSpan = Math.min(count - 1, Math.max(1, Math.round(span / scale)));
  const start = Math.max(0, Math.min(count - 1 - nextSpan, maxStart, Math.round(range.start + span * anchor - nextSpan * focus)));
  return { start, end: start + nextSpan };
}

type Line = { color: string; fill?: boolean; values: number[] };

export function trendOptions(lines: Line[], previous: (number | null)[] | undefined, elapsed: number,
  { start, end }: TrendWindow, colors: ThemeColors) {
  const series: LineSeriesOption[] = [];
  let maximum = 1;
  function add(data: (number | null)[], color: string, style: 'current' | 'previous' | 'pending', fill = false) {
    let visible = 0;
    for (const value of data) {
      if (value === null) continue;
      maximum = Math.max(maximum, value);
      visible++;
    }
    if (!visible) return;
    const comparison = style === 'previous';
    series.push({
      type: 'line', data, silent: true, clip: false, connectNulls: false,
      showSymbol: visible === 1, symbol: 'circle', symbolSize: 8, itemStyle: { color },
      lineStyle: {
        color, width: comparison ? 2 : 2.5, opacity: comparison ? 0.55 : 1,
        type: style === 'pending' ? [4, 5] : 'solid', join: 'round',
      },
      areaStyle: fill && visible > 1 ? {
        origin: 'start', opacity: 1,
        color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [
          { offset: 0, color: chartColor.modifyAlpha(color, 0.22) }, { offset: 1, color: chartColor.modifyAlpha(color, 0) },
        ] },
      } : undefined,
    });
  }
  if (previous) add(previous.slice(start, end + 1), colors.chartComparison, 'previous');
  for (const line of lines) {
    // Nulls keep the entire requested period on the axis without drawing
    // future zeros. Only the segment ending at the open bucket is dashed.
    const values = line.values.slice(start, end + 1);
    add(values.map((value, i) => start + i < elapsed ? value : null), line.color, 'current', line.fill);
    if (elapsed >= start && elapsed <= end) {
      add(values.map((value, i) => start + i >= elapsed - 1 && start + i <= elapsed ? value : null), line.color, 'pending');
    }
  }
  const option: TrendOption = {
    animation: false,
    grid: { left: 0, right: 0, top: 8, bottom: 8 },
    xAxis: { type: 'category', boundaryGap: false, show: false, data: Array.from({ length: end - start + 1 }, (_, i) => String(start + i)) },
    yAxis: {
      type: 'value', min: 0, max: maximum, interval: maximum / 4,
      axisLine: { show: false }, axisTick: { show: false }, axisLabel: { show: false },
      splitLine: { lineStyle: { color: colors.border, opacity: 0.45, type: [3, 5] } },
    },
    series,
  };
  return { option, maximum };
}
