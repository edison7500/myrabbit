import { init, use as register, type ECharts } from 'echarts/core';
import 'echarts/lib/chart/line';
import 'echarts/lib/component/gridSimple';
import { memo, useEffect, useRef } from 'react';
import { SVGRenderer, TrendSurface } from './trend-surface';
import type { TrendOption } from './trend-options';

register(SVGRenderer);

export const TrendPlot = memo(function TrendPlot({ width, height, option }: {
  width: number; height: number; option: TrendOption;
}) {
  const host = useRef<HTMLElement>(null);
  const instance = useRef<ECharts | null>(null);

  useEffect(() => {
    if (!host.current) return;
    const chart = instance.current ??= init(host.current, null, { renderer: 'svg', width, height });
    if (chart.getWidth() !== width || chart.getHeight() !== height) chart.resize({ width, height });
    chart.setOption(option, { notMerge: true, silent: true });
  }, [width, height, option]);

  useEffect(() => () => {
    instance.current?.dispose();
    instance.current = null;
  }, []);

  return <TrendSurface ref={host} />;
});
