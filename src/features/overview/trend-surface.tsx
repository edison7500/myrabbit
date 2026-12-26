import SvgChart from '@wuba/react-native-echarts/svgChart';
import type { Ref } from 'react';

export { SVGRenderer } from '@wuba/react-native-echarts/svgChart';

// The adapter exposes the chart host through its imperative ref. Keep the
// gesture layer outside it so vertical swipes can reach the page ScrollView.
export function TrendSurface({ ref }: { ref: Ref<HTMLElement> }) {
  return <SvgChart ref={ref} handleGesture={false} />;
}
