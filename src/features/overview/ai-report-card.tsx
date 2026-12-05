import { useLanguage } from '@/stores/language';
import { localizeError } from '@/localization/errors';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { History, Sparkles } from 'lucide-react-native';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { CustomAIError, generateCustomReport } from '@/api/custom/client';
import { generateOllamaReport, OllamaError } from '@/api/ollama/client';
import { generateOpenRouterReport, OpenRouterError } from '@/api/openrouter/client';
import type { AnalyticsQueryContext } from '@/api/rybbit/analytics-context';
import { buildAnalyticsQuery, dateRangeLabel } from '@/api/rybbit/date-range';
import { ConnectionError } from '@/api/rybbit/request';
import { SectionHeading, Surface } from '@/components/analytics-ui';
import { SettingsTable } from '@/components/settings-table';
import { createThemedStyles } from '@/constants/themed-styles';
import { layout, radii, spacing, typography } from '@/constants/theme';
import { loadAiReportConfig } from '@/storage/ai-report';
import { loadCachedAiReport, type CachedAiReport } from '@/storage/ai-report-cache';
import type { AiReportProvider } from '@/storage/ai-report-config';
import { getAiReportConfigRevision, subscribeAiReportConfig } from '@/storage/ai-report-config-changes';
import { getAiReportHistoryRevision, listAiReportHistory, saveAiReport } from '@/storage/ai-report-history';
import type { StoredAiReport } from '@/storage/ai-report-history-types';
import { useTheme } from '@/stores/theme';
import { AI_REPORT_PROMPT_VERSION, buildAiReportMessages, loadAiReportEvidence, loadAiReportInput } from './ai-report-data';
import { prepareAiReportText } from './ai-report-language';
import { aiReportLocale, defaultAiReportRange, formatAiReportGeneratedAt, formatAiReportPeriod, resolveAiReportPeriod } from './ai-report-period';
import { hasOverviewData } from './overview-state';
import { ReportMarkdown } from './report-markdown';
import { ReportModelInfo } from './report-model-info';

type Props = {
  connectionId: string | null;
  context: AnalyticsQueryContext;
  onOpenSettings: () => void;
};

const providerNames = { ollama: 'Ollama', openrouter: 'OpenRouter', custom: 'Custom' } satisfies Record<AiReportProvider, string>;
type ReadyConnection = { status: 'ready'; provider: AiReportProvider; destination: string | null; model: string; endpoint: string | null };
type Connection = { status: 'loading' | 'unconfigured' | 'unavailable' } | ReadyConnection;
type ReportError = { text: string; httpStatus?: number };
type ScopedReport = CachedAiReport & { scopeHash: string };

function reportScopeHash(context: AnalyticsQueryContext, connection: ReadyConnection, language: string) {
  const query = buildAnalyticsQuery(context.dateRange, context.timeZone);
  const filters = context.filters.map(({ parameter, type, value }) => JSON.stringify([parameter, type, value])).sort();
  const scope = [context.serverUrl, context.siteId, context.dateRange.preset, query.toString(), filters,
    providerNames[connection.provider], connection.endpoint, connection.model, language];
  return bytesToHex(sha256(utf8ToBytes(JSON.stringify(scope))));
}

export function AiReportCard(props: Props) {
  const revision = useSyncExternalStore(subscribeAiReportConfig, getAiReportConfigRevision, getAiReportConfigRevision);
  return <ReportContent key={JSON.stringify([props.connectionId, props.context.siteId, revision])} {...props} />;
}

function ReportContent({ connectionId, context, onOpenSettings }: Props) {
  const { language, text } = useLanguage();
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  const [connection, setConnection] = useState<Connection>({ status: 'loading' });
  const [history, setHistory] = useState<StoredAiReport[] | null>(() => connectionId ? null : []);
  const [historyError, setHistoryError] = useState(false);
  const { siteId } = context;

  useEffect(() => {
    let active = true;
    loadAiReportConfig().then(config => {
      if (!active) return;
      if (!config) {
        setConnection({ status: 'unconfigured' });
        return;
      }
      const endpoint = 'baseUrl' in config ? config.baseUrl : null;
      const destination = endpoint ? new URL(endpoint).host : null;
      setConnection({ status: 'ready', provider: config.provider, destination, model: config.model, endpoint });
    }).catch(() => {
      if (active) setConnection({ status: 'unavailable' });
    });
    if (connectionId) {
      listAiReportHistory({ connectionId, siteId }).then(reports => {
        if (active) setHistory(reports);
      }).catch(() => {
        if (active) { setHistoryError(true); setHistory([]); }
      });
    }
    return () => { active = false; };
  }, [connectionId, siteId]);

  const locale = aiReportLocale(language);
  const analysisKey = JSON.stringify([context.serverUrl, context.timeZone, context.filters, locale]);
  return <View style={styles.reportSections}>
    <Surface style={styles.card}>
      <SectionHeading title={text('AI Report', 'AI 报告')} icon={Sparkles} />
      {connection.status === 'loading' ? <Text style={styles.detail}>{text('Checking AI report settings…', '正在检查 AI 报告设置…')}</Text> : null}
      {connection.status === 'unconfigured' || connection.status === 'unavailable' ? <>
        <Text style={styles.detail}>{connection.status === 'unavailable' ? text('Could not read AI report settings.', '无法读取 AI 报告设置。') : localizeError('Choose a provider in Settings to generate reports.', language)}</Text>
        <Pressable accessibilityRole="button" onPress={onOpenSettings}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
          <Text style={styles.buttonLabel}>{text('Open Settings', '打开设置')}</Text>
        </Pressable>
      </> : null}
      {connection.status === 'ready' ? <ReportActions key={analysisKey}
        connectionId={connectionId} context={context} connection={connection} locale={locale}
        history={history} onSaved={reports => { setHistory(reports); setHistoryError(false); }} /> : null}
      {historyError ? <Text style={styles.detail}>{text('Could not read recent reports.', '无法读取近期报告。')}</Text> : null}
    </Surface>
    {history?.length ? <RecentReports reports={history} locale={locale} /> : null}
  </View>;
}

function ReportActions({ connectionId, context, connection, locale, history, onSaved }: Omit<Props, 'onOpenSettings'> & {
  connection: ReadyConnection;
  locale: string;
  history: StoredAiReport[] | null;
  onSaved: (reports: StoredAiReport[]) => void;
}) {
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { language, text } = useLanguage();
  const [unsaved, setUnsaved] = useState<ScopedReport | null>(null);
  const [legacy, setLegacy] = useState<ScopedReport | null>(null);
  const [phase, setPhase] = useState<'loading' | 'generating' | 'saving' | null>(null);
  const [error, setError] = useState<ReportError | null>(null);
  const [historyRevision] = useState(getAiReportHistoryRevision);
  const [dateRange, setDateRange] = useState(() => defaultAiReportRange(context.timeZone, new Date()));
  const request = useRef<AbortController | null>(null);
  const scopeHash = reportScopeHash({ ...context, dateRange }, connection, locale);

  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    let active = true;
    if (connectionId?.startsWith('legacy-')) {
      void loadCachedAiReport(scopeHash).then(async cached => {
        if (!cached || !active) return;
        const text = await prepareAiReportText(cached.text, language);
        if (active && historyRevision === getAiReportHistoryRevision() && text) setLegacy({ ...cached, text, scopeHash });
      }).catch(() => {});
    }
    return () => { active = false; };
  }, [connectionId, scopeHash, historyRevision, language]);

  async function generate() {
    if (history === null || request.current || historyRevision !== getAiReportHistoryRevision()) return;
    const requestedAt = Date.now();
    const nextRange = defaultAiReportRange(context.timeZone, new Date(requestedAt));
    const reportContext = { ...context, dateRange: nextRange };
    const reportScope = reportScopeHash(reportContext, connection, locale);
    const controller = new AbortController();
    const revision = getAiReportConfigRevision();
    const isCurrent = () => !controller.signal.aborted && revision === getAiReportConfigRevision() &&
      historyRevision === getAiReportHistoryRevision();
    request.current = controller;
    setDateRange(nextRange);
    setPhase('loading');
    setError(null);
    try {
      const config = await loadAiReportConfig();
      if (!isCurrent()) return;
      if (!config) {
        setError({ text: 'Choose a provider in Settings to generate reports.' });
        return;
      }
      const input = await loadAiReportInput(reportContext, requestedAt, controller.signal);
      if (!isCurrent()) return;
      if (!hasOverviewData(input.overview)) {
        setError({ text: 'No analytics were recorded in the last 7 complete days.' });
        return;
      }
      const evidence = await loadAiReportEvidence(reportContext, input, controller.signal);
      if (!isCurrent()) return;
      const messages = buildAiReportMessages({ ...input, evidence, language });
      setPhase('generating');
      const response = await (config.provider === 'custom' ? generateCustomReport(config, messages, controller.signal)
        : config.provider === 'openrouter' ? generateOpenRouterReport(config, messages, controller.signal)
          : generateOllamaReport(config, messages, controller.signal));
      if (!isCurrent()) return;
      const text = await prepareAiReportText(response, language);
      if (!isCurrent()) return;
      if (!text) {
        setError({ text: 'The model replied in a different language. Try again or choose another model.' });
        return;
      }
      const nextReport = { text, generatedAt: Date.now(), scopeHash: reportScope };
      if (!connectionId) {
        setUnsaved(nextReport);
        setError({ text: 'This report could not be saved to history.' });
        return;
      }
      setPhase('saving');
      try {
        const reports = await saveAiReport({
          ...nextReport, connectionId, siteId: context.siteId, rangePreset: input.dateRange.preset,
          ...resolveAiReportPeriod(input.dateRange, input.timeZone, input.requestedAt), timeZone: input.timeZone,
          snapshotAtMs: input.requestedAt, provider: config.provider, modelId: config.model, promptVersion: AI_REPORT_PROMPT_VERSION,
        });
        if (isCurrent()) { setUnsaved(null); onSaved(reports); }
      } catch {
        if (isCurrent()) {
          setUnsaved(nextReport);
          setError({ text: 'This report could not be saved to history.' });
        }
      }
    } catch (issue) {
      if (isCurrent()) {
        setError(issue instanceof OllamaError || issue instanceof OpenRouterError || issue instanceof CustomAIError
          ? { text: issue.message, httpStatus: issue.httpStatus }
          : { text: issue instanceof ConnectionError ? issue.message : 'Could not generate a report. Try again.' });
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (isCurrent()) setPhase(null);
        controller.abort();
      }
    }
  }

  function cancel() {
    request.current?.abort();
    request.current = null;
    setPhase(null);
  }

  const restoring = history === null;
  const cached = history?.find(row => row.scopeHash === scopeHash && row.promptVersion === AI_REPORT_PROMPT_VERSION);
  const legacyReport = !restoring && legacy?.scopeHash === scopeHash ? legacy : null;
  const unsavedReport = unsaved?.scopeHash === scopeHash ? unsaved : null;
  const report = unsavedReport ?? cached ?? legacyReport;
  const generatedAt = report ? formatAiReportGeneratedAt(report.generatedAt, locale) : null;
  const destination = connection.destination ?? text('OpenRouter and its model provider', 'OpenRouter 及其模型提供商');
  const providerName = connection.provider === 'custom' ? text('Custom', '自定义服务') : providerNames[connection.provider];
  const canCancel = phase === 'loading' || phase === 'generating';
  const canPress = canCancel || (phase === null && !restoring);
  return <>
    <Text style={styles.detail}>{text('Last 7 complete days', '最近 7 个完整自然日')} · {dateRangeLabel(dateRange)}</Text>
    {restoring ? <Text style={styles.detail}>{text('Checking for a saved report…', '正在查找已保存的报告…')}</Text> : null}
    {error ? <Text selectable accessibilityRole="alert" style={styles.error}>
      {localizeError(error.text, language)}{error.httpStatus ? ` (HTTP ${error.httpStatus})` : ''}
    </Text> : null}
    {report ? <>
      <Text style={styles.detail}>{report === legacyReport ? text('Legacy report · ', '旧版报告 · ') : ''}{text(`Generated ${generatedAt}`, `生成于 ${generatedAt}`)}</Text>
      <ReportMarkdown text={report.text} announce />
    </> : null}
    <View testID="ai-report-footer" style={[styles.footer, report && styles.footerDivider]}>
      {phase ? <View style={styles.progress} accessibilityLiveRegion="polite">
        <ActivityIndicator color={colors.accent} />
        <Text style={styles.detail}>{phase === 'loading' ? text('Loading report analytics…', '正在加载报告分析数据…') :
          phase === 'saving' ? text('Saving report…', '正在保存报告…') : text(`Generating with ${providerName}…`, `正在使用 ${providerName} 生成报告…`)}</Text>
      </View> : null}
      <View style={styles.footerRow}>
        {phase !== 'saving' ? <Pressable accessibilityRole="button" accessibilityState={{ disabled: !canPress }}
          disabled={!canPress} onPress={canCancel ? cancel : generate}
          style={({ pressed }) => [styles.button, pressed && styles.pressed, !canPress && styles.disabled]}>
          <Text style={styles.buttonLabel}>{canCancel ? text('Cancel', '取消') : error && !unsavedReport ? text('Try again', '重试') : report ? text('Generate again', '重新生成') : text('Generate report', '生成报告')}</Text>
        </Pressable> : null}
        <ReportModelInfo model={connection.model} provider={providerName} destination={destination} />
      </View>
    </View>
  </>;
}

function RecentReports({ reports, locale }: { reports: StoredAiReport[]; locale: string }) {
  const { text } = useLanguage();
  return <View>
    <SectionHeading title={text('Recent reports', '近期报告')} icon={History} />
    <SettingsTable stackValues rows={reports.map(row => ({
      testID: `ai-report-${row.id}`,
      label: formatAiReportPeriod(row, locale),
      value: `${formatAiReportGeneratedAt(row.generatedAt, locale)} · ${row.modelId}`,
      href: { pathname: '/(tabs)/overview/reports/[reportId]', params: { reportId: String(row.id) } },
    }))} />
  </View>;
}

const themedStyles = createThemedStyles(colors => ({
  reportSections: { gap: spacing.xxl },
  card: { gap: spacing.sm },
  detail: { ...typography.label, color: colors.muted, flexShrink: 1 },
  error: { ...typography.label, color: colors.danger },
  progress: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  button: { minHeight: layout.touchTarget, alignSelf: 'flex-start', justifyContent: 'center', paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs, backgroundColor: colors.accentSurface, borderRadius: radii.control, borderCurve: 'continuous' },
  buttonLabel: { ...typography.label, color: colors.accent, fontWeight: '600' },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
  footer: { gap: spacing.sm },
  footerDivider: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm },
  footerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
}));
