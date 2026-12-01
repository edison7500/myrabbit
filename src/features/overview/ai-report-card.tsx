import { useLanguage } from '@/stores/language';
import { localizeError } from '@/localization/errors';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { ChevronDown, ChevronRight, History, Sparkles } from 'lucide-react-native';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { generateOllamaReport, OllamaError } from '@/api/ollama/client';
import { generateOpenRouterReport, OpenRouterError } from '@/api/openrouter/client';
import type { AnalyticsQueryContext } from '@/api/rybbit/analytics-context';
import { buildAnalyticsQuery } from '@/api/rybbit/date-range';
import { SectionHeading, Surface } from '@/components/analytics-ui';
import { createThemedStyles } from '@/constants/themed-styles';
import { layout, radii, spacing, typography } from '@/constants/theme';
import { loadAiReportConfig } from '@/storage/ai-report';
import { loadCachedAiReport, type CachedAiReport } from '@/storage/ai-report-cache';
import { getAiReportConfigRevision, subscribeAiReportConfig } from '@/storage/ai-report-config-changes';
import { getAiReportHistoryRevision, listAiReportHistory, saveAiReport } from '@/storage/ai-report-history';
import type { StoredAiReport } from '@/storage/ai-report-history-types';
import { useTheme } from '@/stores/theme';
import { AI_REPORT_PROMPT_VERSION, buildAiReportMessages, loadAiReportEvidence } from './ai-report-data';
import { formatAiReportPeriod, resolveAiReportPeriod } from './ai-report-period';
import { ReportMarkdown } from './report-markdown';
import { ReportModelInfo } from './report-model-info';

type Props = {
  connectionId: string | null;
  context: AnalyticsQueryContext;
  input: Parameters<typeof buildAiReportMessages>[0] | null;
  waiting: boolean;
  onOpenSettings: () => void;
};

type ReadyConnection = { status: 'ready'; name: 'Ollama' | 'OpenRouter'; destination: string | null; model: string; endpoint: string | null };
type Connection = { status: 'loading' | 'unconfigured' | 'unavailable' } | ReadyConnection;
type ReportError = { text: string; httpStatus?: number };

function reportScopeHash(context: AnalyticsQueryContext, connection: ReadyConnection, language: string, requestedAt: number) {
  const query = buildAnalyticsQuery(context.dateRange, context.timeZone, new Date(requestedAt));
  const filters = context.filters.map(({ parameter, type, value }) => JSON.stringify([parameter, type, value])).sort();
  const scope = [context.serverUrl, context.siteId, context.dateRange.preset, query.toString(), filters,
    connection.name, connection.endpoint, connection.model, language];
  return bytesToHex(sha256(utf8ToBytes(JSON.stringify(scope))));
}

function cacheMaxAge(preset: AnalyticsQueryContext['dateRange']['preset']) {
  if (preset === 'last-30-minutes') return 30 * 60_000;
  if (preset === 'last-24-hours') return 24 * 60 * 60_000;
  return Infinity;
}

export function AiReportCard(props: Props) {
  const revision = useSyncExternalStore(subscribeAiReportConfig, getAiReportConfigRevision, getAiReportConfigRevision);
  return <ReportContent key={JSON.stringify([props.connectionId, props.context.siteId, revision])} {...props} />;
}

function ReportContent({ connectionId, context, input, waiting, onOpenSettings }: Props) {
  const { language, text } = useLanguage();
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  const [connection, setConnection] = useState<Connection>({ status: 'loading' });
  const [openedAt] = useState(Date.now);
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
      const name = config.provider === 'openrouter' ? 'OpenRouter' : 'Ollama';
      const endpoint = config.provider === 'ollama' ? config.baseUrl : null;
      const destination = endpoint ? new URL(endpoint).host : null;
      setConnection({ status: 'ready', name, destination, model: config.model, endpoint });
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

  const deviceLocale = Intl.DateTimeFormat().resolvedOptions().locale;
  // Preserve the existing cached report scope for English device locales.
  const locale = language === 'en' && deviceLocale.startsWith('en-') ? deviceLocale : language;
  const scopeHash = connection.status === 'ready' ? reportScopeHash(context, connection, locale, input?.requestedAt ?? openedAt) : null;
  return <Surface style={styles.card}>
    <SectionHeading title={text('AI Report', 'AI 报告')} icon={Sparkles} />
    {connection.status === 'loading' ? <Text style={styles.detail}>{text('Checking AI report settings…', '正在检查 AI 报告设置…')}</Text> : null}
    {connection.status === 'unconfigured' || connection.status === 'unavailable' ? <>
      <Text style={styles.detail}>{connection.status === 'unavailable' ? text('Could not read AI report settings.', '无法读取 AI 报告设置。') : localizeError('Choose a provider in Settings to generate reports.', language)}</Text>
      <Pressable accessibilityRole="button" onPress={onOpenSettings}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text style={styles.buttonLabel}>{text('Open Settings', '打开设置')}</Text>
      </Pressable>
    </> : null}
    {connection.status === 'ready' && scopeHash ? <ReportActions key={scopeHash} scopeHash={scopeHash}
      connectionId={connectionId} context={context} connection={connection} input={input} waiting={waiting} locale={locale}
      history={history} onSaved={reports => { setHistory(reports); setHistoryError(false); }} /> : null}
    {historyError ? <Text style={styles.detail}>{text('Could not read recent reports.', '无法读取近期报告。')}</Text> : null}
    {history?.length ? <RecentReports reports={history} locale={locale} /> : null}
  </Surface>;
}

function ReportActions({ scopeHash, connectionId, context, connection, input, waiting, locale, history, onSaved }: Omit<Props, 'onOpenSettings'> & {
  scopeHash: string;
  connection: ReadyConnection;
  locale: string;
  history: StoredAiReport[] | null;
  onSaved: (reports: StoredAiReport[]) => void;
}) {
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { language, text } = useLanguage();
  const [unsaved, setUnsaved] = useState<CachedAiReport | null>(null);
  const [legacy, setLegacy] = useState<CachedAiReport | null>(null);
  const [phase, setPhase] = useState<'generating' | 'saving' | null>(null);
  const [error, setError] = useState<ReportError | null>(null);
  const [historyRevision] = useState(getAiReportHistoryRevision);
  const [openedAt] = useState(Date.now);
  const request = useRef<AbortController | null>(null);
  const maxAge = cacheMaxAge(context.dateRange.preset);

  useEffect(() => {
    let active = true;
    if (connectionId?.startsWith('legacy-')) {
      void loadCachedAiReport(scopeHash).then(cached => {
        if (active && historyRevision === getAiReportHistoryRevision()) setLegacy(cached);
      }).catch(() => {});
    }
    return () => { active = false; request.current?.abort(); };
  }, [connectionId, scopeHash, historyRevision]);

  async function generate() {
    if (!input || history === null || request.current || historyRevision !== getAiReportHistoryRevision()) return;
    const controller = new AbortController();
    const revision = getAiReportConfigRevision();
    const isCurrent = () => !controller.signal.aborted && revision === getAiReportConfigRevision() &&
      historyRevision === getAiReportHistoryRevision();
    request.current = controller;
    setPhase('generating');
    setError(null);
    try {
      const config = await loadAiReportConfig();
      if (!isCurrent()) return;
      if (!config) {
        setError({ text: 'Choose a provider in Settings to generate reports.' });
        return;
      }
      const evidence = await loadAiReportEvidence(context, input, controller.signal);
      if (!isCurrent()) return;
      const messages = buildAiReportMessages({ ...input, evidence, language: locale });
      const text = await (config.provider === 'openrouter'
        ? generateOpenRouterReport(config, messages, controller.signal)
        : generateOllamaReport(config, messages, controller.signal));
      if (!isCurrent()) return;
      const nextReport = { text, generatedAt: Date.now() };
      if (!connectionId) {
        setUnsaved(nextReport);
        setError({ text: 'This report could not be saved to history.' });
        return;
      }
      setPhase('saving');
      try {
        const reports = await saveAiReport({
          ...nextReport, connectionId, siteId: context.siteId, scopeHash, rangePreset: input.dateRange.preset,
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
        setError(issue instanceof OllamaError || issue instanceof OpenRouterError
          ? { text: issue.message, httpStatus: issue.httpStatus }
          : { text: 'Could not generate a report. Try again.' });
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (isCurrent()) setPhase(null);
      }
    }
  }

  function cancel() {
    request.current?.abort();
    request.current = null;
    setPhase(null);
  }

  const restoring = history === null;
  const cached = history?.find(row => row.scopeHash === scopeHash && row.promptVersion === AI_REPORT_PROMPT_VERSION && openedAt - row.generatedAt < maxAge);
  const legacyReport = !restoring && legacy && openedAt - legacy.generatedAt < maxAge ? legacy : null;
  const report = unsaved ?? cached ?? legacyReport;
  const generatedAt = report ? formatGeneratedAt(report.generatedAt, locale) : null;
  const destination = connection.destination ?? text('OpenRouter and its model provider', 'OpenRouter 及其模型提供商');
  const canPress = phase === 'generating' || (phase === null && !restoring && Boolean(input));
  return <>
    {restoring ? <Text style={styles.detail}>{text('Checking for a saved report…', '正在查找已保存的报告…')}</Text> : null}
    {!restoring && !input ? <Text style={styles.detail}>{waiting ? text('Waiting for Dashboard data…', '正在等待概览数据…') : text('Load Dashboard metrics to generate a report.', '加载概览指标后即可生成报告。')}</Text> : null}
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
        <Text style={styles.detail}>{phase === 'saving' ? text('Saving report…', '正在保存报告…') : text(`Generating with ${connection.name}…`, `正在使用 ${connection.name} 生成报告…`)}</Text>
      </View> : null}
      <View style={styles.footerRow}>
        {phase !== 'saving' ? <Pressable accessibilityRole="button" accessibilityState={{ disabled: !canPress }}
          disabled={!canPress} onPress={phase === 'generating' ? cancel : generate}
          style={({ pressed }) => [styles.button, pressed && styles.pressed, !canPress && styles.disabled]}>
          <Text style={styles.buttonLabel}>{phase === 'generating' ? text('Cancel', '取消') : error && !unsaved ? text('Try again', '重试') : report ? text('Generate again', '重新生成') : text('Generate report', '生成报告')}</Text>
        </Pressable> : null}
        <ReportModelInfo model={connection.model} provider={connection.name} destination={destination} />
      </View>
    </View>
  </>;
}

function formatGeneratedAt(timestamp: number, locale: string) {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(timestamp);
}

function RecentReports({ reports, locale }: { reports: StoredAiReport[]; locale: string }) {
  const { text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const [expanded, setExpanded] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const Indicator = expanded ? ChevronDown : ChevronRight;
  return <View style={styles.history}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(value => !value)}
      style={({ pressed }) => [styles.historyRow, pressed && styles.pressed]}>
      <History size={18} color={colors.accent} accessible={false} />
      <Text style={[styles.historyTitle, styles.rowText]}>{text('Recent reports', '近期报告')}</Text>
      <Indicator size={16} color={colors.muted} accessible={false} />
    </Pressable>
    {expanded ? reports.map(row => {
      const selected = row.id === selectedId;
      const Chevron = selected ? ChevronDown : ChevronRight;
      return <View key={row.id} style={styles.historyItem}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: selected }} onPress={() => setSelectedId(selected ? null : row.id)}
          style={({ pressed }) => [styles.historyRow, pressed && styles.pressed]}>
          <View style={styles.rowText}>
            <Text style={styles.historyTitle}>{formatAiReportPeriod(row, locale)}</Text>
            <Text style={styles.detail}>{formatGeneratedAt(row.generatedAt, locale)} · {row.modelId}</Text>
          </View>
          <Chevron size={16} color={colors.muted} accessible={false} />
        </Pressable>
        {selected ? <ReportMarkdown text={row.text} /> : null}
      </View>;
    }) : null}
  </View>;
}

const themedStyles = createThemedStyles(colors => ({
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
  history: { marginTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  historyRow: { minHeight: layout.touchTarget, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  historyItem: { borderTopWidth: 1, borderTopColor: colors.border, paddingLeft: spacing.md },
  historyTitle: { ...typography.label, color: colors.text, fontWeight: '600' },
  rowText: { flex: 1, gap: spacing.xs },
}));
