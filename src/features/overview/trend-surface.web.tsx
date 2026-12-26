import type { Ref } from 'react';

export { SVGRenderer } from 'echarts/renderers';

export function TrendSurface({ ref }: { ref: Ref<HTMLDivElement> }) {
  return <div ref={ref} />;
}
