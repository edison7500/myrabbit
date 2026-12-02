import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Surface } from '@/components/analytics-ui';
import { EmptyState, ErrorState, LoadingState } from '@/components/content-state';
import { Screen } from '@/components/screen';
import { spacing, typography } from '@/constants/theme';
import { createThemedStyles } from '@/constants/themed-styles';
import { listAiReportHistory } from '@/storage/ai-report-history';
import type { AiReportScope, StoredAiReport } from '@/storage/ai-report-history-types';
import { useLanguage } from '@/stores/language';
import { useSession } from '@/stores/session';
import { useTheme } from '@/stores/theme';
import { aiReportLocale, formatAiReportGeneratedAt, formatAiReportPeriod } from './ai-report-period';
import { ReportMarkdown } from './report-markdown';

type ReportState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; report: StoredAiReport | undefined };

export default function AiReportDetailScreen({ reportId }: { reportId?: string | string[] }) {
  const { text } = useLanguage();
  const { connectionId, site } = useSession();
  const id = typeof reportId === 'string' && /^[1-9]\d*$/.test(reportId) ? Number(reportId) : 0;

  return <Screen title={text('AI Report', 'AI 报告')} description={null} navigationHeader tabScreen>
    {connectionId && site && id > 0 && Number.isSafeInteger(id) ?
      <SavedReport key={JSON.stringify([connectionId, site.id, id])} connectionId={connectionId} siteId={site.id} id={id} /> :
      <UnavailableReport />}
  </Screen>;
}

function SavedReport({ connectionId, siteId, id }: AiReportScope & { id: number }) {
  const { language, text } = useLanguage();
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  const [state, setState] = useState<ReportState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    listAiReportHistory({ connectionId, siteId }).then(reports => {
      if (active) setState({ status: 'ready', report: reports.find(report => report.id === id) });
    }).catch(() => {
      if (active) setState({ status: 'error' });
    });
    return () => { active = false; };
  }, [attempt, connectionId, siteId, id]);

  if (state.status === 'loading') return <LoadingState variant="summary" message={text('Loading report…', '正在加载报告…')} />;
  if (state.status === 'error') return <ErrorState message={text('Could not read the saved report.', '无法读取已保存的报告。')} onRetry={() => {
    setState({ status: 'loading' });
    setAttempt(value => value + 1);
  }} />;
  if (!state.report) return <UnavailableReport />;

  const { report } = state;
  const locale = aiReportLocale(language);
  return <Surface style={styles.report}>
    <View style={styles.heading}>
      <Text accessibilityRole="header" selectable style={styles.period}>{formatAiReportPeriod(report, locale)}</Text>
      <Text selectable style={styles.detail}>{formatAiReportGeneratedAt(report.generatedAt, locale)} · {report.modelId}</Text>
    </View>
    <ReportMarkdown text={report.text} />
  </Surface>;
}

function UnavailableReport() {
  const { text } = useLanguage();
  return <EmptyState message={text('This report is no longer available.', '此报告已无法查看。')} />;
}

const themedStyles = createThemedStyles(colors => ({
  report: { gap: spacing.md },
  heading: { gap: spacing.xs, paddingBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  period: { ...typography.section, color: colors.text },
  detail: { ...typography.label, color: colors.muted },
}));
