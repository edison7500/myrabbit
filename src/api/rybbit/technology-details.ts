import type { AnalyticsFilter, AnalyticsQueryContext } from '@/api/rybbit/analytics-context';
import { getBreakdown, type BreakdownItem } from '@/api/rybbit/breakdown';

const versionDimensions = {
  browser: 'browser_version',
  operating_system: 'operating_system_version',
} as const;

export type TechnologyDetailKind = keyof typeof versionDimensions;

export async function getTechnologyDetails(
  context: AnalyticsQueryContext,
  kind: TechnologyDetailKind,
  value: string,
  signal: AbortSignal,
): Promise<BreakdownItem[]> {
  const exactParent: AnalyticsFilter = { parameter: kind, type: 'equals', value: [value] };
  const hasExactParent = context.filters.some(filter =>
    filter.parameter === kind && filter.type === 'equals' && filter.value.length === 1 && filter.value[0] === value);
  const { items } = await getBreakdown({
    context: hasExactParent ? context : { ...context, filters: [...context.filters, exactParent] },
    dimension: versionDimensions[kind],
    limit: 10,
  }, signal);
  return items;
}
