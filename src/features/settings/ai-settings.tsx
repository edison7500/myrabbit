import { Host, Picker } from '@expo/ui';
import { useFocusEffect } from 'expo-router';
import { Cloud, Server, Sparkles } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { listOllamaModels, OllamaError } from '@/api/ollama/client';
import { listOpenRouterModels, OpenRouterError } from '@/api/openrouter/client';
import { Surface } from '@/components/analytics-ui';
import { confirmRemoval } from '@/components/confirm-removal';
import { Screen } from '@/components/screen';
import { SettingsTable } from '@/components/settings-table';
import { createThemedStyles } from '@/constants/themed-styles';
import { layout, radii, spacing, typography } from '@/constants/theme';
import { localizeError } from '@/localization/errors';
import { activateAiReportProvider, clearAiReportConfig, loadAiReportConfig, loadAiReportProviderStatus, saveAiReportConfig } from '@/storage/ai-report';
import { normalizeOpenRouterConfig, normalizeOpenRouterKey, type AiReportConfig, type AiReportProvider } from '@/storage/ai-report-config';
import { getAiReportConfigRevision, subscribeAiReportConfig } from '@/storage/ai-report-config-changes';
import { isOllamaCloudUrl, normalizeOllamaConfig, normalizeOllamaConnection } from '@/storage/ollama-config';
import { useLanguage } from '@/stores/language';
import { useTheme } from '@/stores/theme';

const emptyDraft = { baseUrl: '', model: '', apiKey: '' };
const providerNames = { ollama: 'Ollama', openrouter: 'OpenRouter' } satisfies Record<AiReportProvider, string>;
const providerLinks = [
  { provider: 'ollama', leading: Server, href: '/(tabs)/settings/ai-provider/ollama' },
  { provider: 'openrouter', leading: Cloud, href: '/(tabs)/settings/ai-provider/openrouter' },
] as const;
const MODEL_MENU_LIMIT = 30;
type Verification = { revision: number; models: string[] };
type SavedSettings = ReturnType<typeof summarizeSettings> | 'unreadable' | null;
type SettingsAction = 'save' | 'activate' | 'remove';
type SettingsMessage = [english: string, simplifiedChinese: string];
type ProviderStatus = { state: 'loading' | 'unavailable' } | { state: 'ready'; activeProvider: AiReportProvider | null };

function summarizeSettings({ baseUrl, model, apiKey }: typeof emptyDraft) {
  return { baseUrl, model, hasApiKey: apiKey.length > 0 };
}

function isFreeOpenRouterModel(model: string) {
  return model === 'openrouter/free' || model.endsWith(':free');
}

function useProviderStatus() {
  const revision = useSyncExternalStore(subscribeAiReportConfig, getAiReportConfigRevision, getAiReportConfigRevision);
  const [status, setStatus] = useState<ProviderStatus>({ state: 'loading' });
  useEffect(() => {
    let active = true;
    loadAiReportProviderStatus().then(({ activeProvider }) => {
      if (active) setStatus({ state: 'ready', activeProvider });
    }).catch(() => {
      if (active) setStatus({ state: 'unavailable' });
    });
    return () => { active = false; };
  }, [revision]);
  return status;
}

export function AiSettings() {
  const { scheme } = useTheme();
  const { text } = useLanguage();
  const styles = themedStyles[scheme];
  const status = useProviderStatus();
  const value = status.state === 'ready' ? (status.activeProvider ? providerNames[status.activeProvider] : text('Not configured', '未配置')) :
    (status.state === 'loading' ? text('Loading…', '正在加载…') : text('Unavailable', '不可用'));

  return <View style={styles.group}>
    <Text accessibilityRole="header" style={styles.groupLabel}>{text('AI REPORTS', 'AI 报告')}</Text>
    <SettingsTable rows={[{ label: text('AI Provider', 'AI 服务提供商'), value, leading: Sparkles, href: '/(tabs)/settings/ai-provider', testID: 'ai-provider-row' }]} />
  </View>;
}

export function AiProvidersScreen() {
  const { scheme } = useTheme();
  const { text } = useLanguage();
  const styles = themedStyles[scheme];
  const status = useProviderStatus();
  const active = status.state === 'ready' ? status.activeProvider : null;

  // iOS can scroll this list in response to keyboard events from a provider form above it.
  return <Screen tabScreen navigationHeader title={text('AI Provider', 'AI 服务提供商')} description={null} automaticallyAdjustKeyboardInsets={false}>
    <SettingsTable rows={providerLinks.map(({ provider, leading, href }) => ({
      label: providerNames[provider], leading, href, testID: `ai-provider-${provider}`,
      value: active === provider ? text('Active', '使用中') : undefined, selected: active === provider,
    }))} />
    {status.state === 'unavailable' ? <Text accessibilityRole="alert" style={styles.error}>
      {text('Could not read the active AI report provider.', '无法读取当前使用的 AI 报告服务提供商。')}
    </Text> : null}
  </Screen>;
}

export function AiProviderSettingsScreen({ provider }: { provider: AiReportProvider }) {
  const { scheme } = useTheme();
  const { text } = useLanguage();
  const styles = themedStyles[scheme];
  const status = useProviderStatus();
  const active = status.state === 'ready' ? status.activeProvider === provider : null;

  return <Screen tabScreen navigationHeader title={providerNames[provider]} description={null}>
    <Surface style={styles.card}>
      <ProviderSettings key={provider} provider={provider} active={active} />
    </Surface>
    {process.env.EXPO_OS === 'web' ? <Text style={styles.note}>{text(
      'Settings are kept in memory until this page is refreshed.', '设置仅保存在内存中，刷新页面后会清除。',
    )}</Text> : null}
  </Screen>;
}

function ProviderSettings({ provider, active }: { provider: AiReportProvider; active: boolean | null }) {
  const { colors, scheme } = useTheme();
  const { language, text } = useLanguage();
  const styles = themedStyles[scheme];
  const name = providerNames[provider];
  const openRouter = provider === 'openrouter';
  const [draft, setDraft] = useState(emptyDraft);
  const [saved, setSaved] = useState<SavedSettings>(null);
  const [keyEdited, setKeyEdited] = useState(false);
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState(false);
  const [writing, setWriting] = useState(false);
  const [verification, setVerification] = useState<Verification | null>(null);
  const [modelSearch, setModelSearch] = useState('');
  const [error, setError] = useState<string | SettingsMessage | null>(null);
  const [notice, setNotice] = useState<SettingsMessage | null>(null);
  const mounted = useRef(false);
  const writeInProgress = useRef(false);
  const testRequest = useRef<AbortController | null>(null);
  const revision = useRef(0);
  const tokenInput = useRef<TextInput>(null);

  useEffect(() => {
    let active = true;
    mounted.current = true;
    loadAiReportConfig(provider).then(config => {
      if (!active || config?.provider !== provider) return;
      const values = { baseUrl: config.provider === 'ollama' ? config.baseUrl : '', model: config.model, apiKey: config.apiKey };
      setDraft(values);
      setSaved(summarizeSettings(values));
    }).catch(() => {
      if (!active) return;
      setSaved('unreadable');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; mounted.current = false; };
  }, [provider]);

  const cancelTest = useCallback(() => {
    const controller = testRequest.current;
    if (!controller) return;
    testRequest.current = null;
    controller.abort();
    setTesting(false);
  }, []);
  useFocusEffect(useCallback(() => cancelTest, [cancelTest]));

  function invalidateTest() {
    cancelTest();
    revision.current += 1;
    setVerification(null);
    setModelSearch('');
  }

  function updateConnection(field: 'baseUrl' | 'apiKey', value: string) {
    if (loading || saved === 'unreadable' || writeInProgress.current) return;
    invalidateTest();
    setError(null);
    setNotice(null);
    setKeyEdited(true);
    if (field === 'baseUrl') {
      // A token entered for one endpoint must never follow a URL edit to another.
      setDraft(current => ({ ...current, baseUrl: value, apiKey: '' }));
    } else {
      setDraft(current => ({ ...current, apiKey: value }));
    }
  }

  async function testConnection() {
    if (loading || saved === 'unreadable' || writeInProgress.current || testRequest.current) return;
    invalidateTest();
    setError(null);
    setNotice(null);

    let loadModels: (signal: AbortSignal) => Promise<string[]>;
    try {
      if (openRouter) {
        const apiKey = normalizeOpenRouterKey(draft.apiKey);
        loadModels = signal => listOpenRouterModels(apiKey, signal);
      } else {
        const connection = normalizeOllamaConnection(draft);
        loadModels = signal => listOllamaModels(connection, signal);
      }
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : [`Enter valid ${name} connection settings.`, `请输入有效的 ${name} 连接设置。`]);
      return;
    }
    const controller = new AbortController();
    const testedRevision = revision.current;
    testRequest.current = controller;
    setTesting(true);
    try {
      const models = await loadModels(controller.signal);
      if (testRequest.current !== controller) return;
      setVerification({ revision: testedRevision, models });
      const suggestedModel = openRouter ? (models.includes('openrouter/free') ? 'openrouter/free' : '') :
        (models.length === 1 ? models[0] : '');
      setDraft(current => ({ ...current, model: models.includes(current.model) ? current.model : suggestedModel }));
    } catch (issue) {
      if (testRequest.current === controller) {
        setError(issue instanceof OllamaError || issue instanceof OpenRouterError ? issue.message :
          [`Could not check ${name}. Try again.`, `无法检查 ${name} 连接，请重试。`]);
      }
    } finally {
      if (testRequest.current === controller) {
        testRequest.current = null;
        setTesting(false);
      }
    }
  }

  function selectModel(model: string) {
    if (writeInProgress.current || verification?.revision !== revision.current) return;
    if (model && !verification.models.includes(model)) return;
    setDraft(current => ({ ...current, model }));
    setError(null);
    setNotice(null);
  }

  async function changeSavedConfig(action: SettingsAction) {
    if (loading || saved === 'unreadable' || writeInProgress.current) return;
    if (action === 'save' && (testRequest.current || verification?.revision !== revision.current ||
        !verification.models.includes(draft.model))) return;
    if (action === 'remove' && !saved) return;
    if (action === 'activate' && (!saved || active !== false)) return;

    writeInProgress.current = true;
    try {
      if (action === 'remove') {
        const confirmed = await confirmRemoval({
          title: text(`Remove ${name} settings?`, `移除 ${name} 设置？`),
          message: text(`To generate reports with ${name}, you'll need to set it up again.`, `若要继续用 ${name} 生成报告，需要重新配置。`),
          cancelLabel: text('Cancel', '取消'),
          removeLabel: text('Remove', '移除'),
        });
        if (!confirmed || !mounted.current) return;
      }

      setWriting(true);
      setNotice(null);
      setError(null);
      if (action !== 'save') invalidateTest();
      if (action === 'save') {
        const config: AiReportConfig = openRouter ? { provider: 'openrouter', ...normalizeOpenRouterConfig(draft) } :
          { provider: 'ollama', ...normalizeOllamaConfig(draft) };
        await saveAiReportConfig(config);
        if (mounted.current) {
          const values = { baseUrl: config.provider === 'ollama' ? config.baseUrl : '', model: config.model, apiKey: config.apiKey };
          setDraft(values);
          setSaved(summarizeSettings(values));
          setKeyEdited(false);
          setNotice([`${name} settings saved.`, `已保存 ${name} 设置。`]);
        }
      } else if (action === 'activate') {
        await activateAiReportProvider(provider);
        if (mounted.current) setNotice([`${name} is active for reports.`, `已启用 ${name} 生成报告。`]);
      } else {
        await clearAiReportConfig(provider);
        if (mounted.current) {
          setDraft(emptyDraft);
          setSaved(null);
          setKeyEdited(false);
          setNotice([`${name} settings removed.`, `已移除 ${name} 设置。`]);
        }
      }
    } catch {
      if (mounted.current) {
        setError(action === 'activate' ? [`Could not activate ${name}. Try again.`, `无法启用 ${name}，请重试。`] :
          [`Could not ${action} the ${name} settings. Try again.`, `无法${action === 'save' ? '保存' : '移除'} ${name} 设置，请重试。`]);
      }
    } finally {
      writeInProgress.current = false;
      if (mounted.current) setWriting(false);
    }
  }

  if (saved === 'unreadable') {
    return <Text selectable accessibilityRole="alert" style={styles.error}>
      {text(`Could not load the saved ${name} settings.`, `无法加载已保存的 ${name} 设置。`)}
    </Text>;
  }

  const models = verification?.models ?? [];
  const search = modelSearch.trim().toLowerCase();
  const matchingModels = openRouter && search ? models.filter(model => model.toLowerCase().includes(search)) : models;
  const visibleModels = openRouter ? matchingModels.slice(0, MODEL_MENU_LIMIT) : models;
  if (openRouter && models.includes(draft.model) && !visibleModels.includes(draft.model)) visibleModels.unshift(draft.model);
  const blocked = loading || writing;
  const canSave = !blocked && !testing && models.includes(draft.model);
  const cloud = !openRouter && isOllamaCloudUrl(draft.baseUrl);
  const cloudOnWeb = cloud && process.env.EXPO_OS === 'web';
  const keyRequired = openRouter || cloud;
  const keyFieldTitle = openRouter ? text('OpenRouter API key (required)', 'OpenRouter API 密钥（必填）') :
    cloud ? text('Ollama Cloud API key (required)', 'Ollama Cloud API 密钥（必填）') : text('Bearer token (optional)', 'Bearer 令牌（选填）');
  const keyLabel = keyRequired ? 'API key' : 'Token';
  const chineseKeyLabel = keyRequired ? 'API 密钥' : '令牌';
  const draftHasKey = draft.apiKey.trim().length > 0;
  const currentKeySaved = saved?.hasApiKey && !keyEdited;
  const keepUsingSavedKey = active && saved?.hasApiKey && keyEdited;
  const needsSave = keyEdited || saved?.baseUrl !== draft.baseUrl || saved?.model !== draft.model;

  return <>
    {openRouter ? <Text style={styles.note}>{text(
      'Reports send aggregate analytics to OpenRouter and its model provider. Free models have usage limits. Paid models may incur charges.',
      '生成报告时会将汇总分析数据发送给 OpenRouter 及其模型提供商。免费模型有用量限制，付费模型可能产生费用。',
    )}</Text> : null}
    {saved ? <Text selectable style={styles.saved}>{text(`Saved model: ${saved.model}`, `已保存的模型：${saved.model}`)}</Text> : null}
    {!openRouter ? <View style={styles.field}>
      <Text style={styles.label}>{text('Server URL', '服务器地址')}</Text>
      <TextInput accessibilityLabel={text('Ollama server URL', 'Ollama 服务器地址')} style={styles.input} value={draft.baseUrl}
        editable={!blocked} onChangeText={value => updateConnection('baseUrl', value)}
        placeholder="https://ollama.example.com" placeholderTextColor={colors.muted}
        keyboardType="url" keyboardAppearance={scheme} selectionColor={colors.accent}
        autoCapitalize="none" autoCorrect={false} autoComplete="off" returnKeyType="next"
        onSubmitEditing={() => tokenInput.current?.focus()} />
    </View> : null}
    <View style={styles.field}>
      <Text style={styles.label}>{keyFieldTitle}</Text>
      <TextInput ref={tokenInput} accessibilityLabel={keyRequired ? keyFieldTitle : text('Ollama Bearer token', 'Ollama Bearer 令牌')} style={styles.input} value={draft.apiKey}
        editable={!blocked} onChangeText={value => updateConnection('apiKey', value)} secureTextEntry
        placeholder={keyRequired ? text(`Enter your ${name} API key`, `请输入 ${name} API 密钥`) : text('Enter a token if required', '如有需要，请输入令牌')}
        placeholderTextColor={colors.muted}
        keyboardAppearance={scheme} selectionColor={colors.accent}
        autoCapitalize="none" autoCorrect={false} autoComplete="off" textContentType="none" />
      <Text style={styles.note}>{openRouter ? text('Create an API key in your OpenRouter account.', '请在 OpenRouter 账户中创建 API 密钥。') :
        cloudOnWeb ? text('Use the native MyRabbit app to connect directly to Ollama Cloud.', '请使用 MyRabbit 原生应用直接连接 Ollama Cloud。') :
          cloud ? text('Test Connection checks the key against Ollama Cloud.', '测试连接时会向 Ollama Cloud 验证密钥。') :
          text('Use the address reachable from this device. A token requires HTTPS.', '请使用此设备可访问的地址。使用令牌时需要 HTTPS。')}</Text>
      {draftHasKey ? <Text accessibilityLiveRegion="polite" style={styles.note}>
        {currentKeySaved ? text(`${keyLabel} saved${active ? ' for reports' : ''}.`, `${chineseKeyLabel}已保存${active ? '，将用于生成报告' : ''}。`) :
          text(`${keyLabel} pending save.`, `${chineseKeyLabel}尚未保存。`)}
      </Text> : null}
      {keepUsingSavedKey ? <Text style={styles.note}>{text('Reports still use the saved key.', '生成报告时仍会使用已保存的密钥。')}</Text> : null}
    </View>
    <Pressable accessibilityRole="button" accessibilityState={{ busy: testing, disabled: blocked }}
      disabled={blocked} onPress={testing ? cancelTest : testConnection}
      style={[styles.button, styles.secondaryButton, blocked && styles.disabled]}>
      {loading || testing ? <ActivityIndicator color={colors.accent} accessible={false} /> : null}
      <Text style={styles.secondaryAction}>{testing ? text('Cancel Test', '取消测试') : text('Test Connection', '测试连接')}</Text>
    </Pressable>
    {verification ? <Text accessibilityLiveRegion="polite" style={styles.saved}>
      {openRouter ? text('OpenRouter accepted the API key.', 'OpenRouter 已验证 API 密钥。') :
        cloud ? text('Ollama Cloud accepted the API key.', 'Ollama Cloud 已验证 API 密钥。') :
          text('Connected to your Ollama server.', '已连接到 Ollama 服务器。')}
    </Text> : null}
    {models.length ? <View style={styles.field}>
      <Text accessibilityLiveRegion="polite" style={styles.label}>{text(
        `${openRouter || cloud ? 'Model' : 'Installed model'} (${models.length} available)`,
        `${openRouter || cloud ? '模型' : '已安装的模型'}（${models.length} 个可用）`,
      )}</Text>
      {openRouter ? <TextInput accessibilityLabel={text('Search OpenRouter models', '搜索 OpenRouter 模型')} style={styles.input}
        value={modelSearch} onChangeText={setModelSearch} editable={!blocked} placeholder={text('Search models by name', '按名称搜索模型')}
        placeholderTextColor={colors.muted} keyboardAppearance={scheme} selectionColor={colors.accent}
        autoCapitalize="none" autoCorrect={false} /> : null}
      <Host matchContents={{ vertical: true }} colorScheme={scheme} seedColor={colors.accent} ignoreSafeArea="all" style={styles.picker}>
        <Picker testID={`${provider}-model-picker`} selectedValue={draft.model} onValueChange={selectModel} enabled={!blocked}>
          <Picker.Item label={text('Choose a model', '选择模型')} value="" />
          {visibleModels.map(model => <Picker.Item key={model}
            label={openRouter && isFreeOpenRouterModel(model) ? text(`${model} (Free)`, `${model}（免费）`) : model} value={model} />)}
        </Picker>
      </Host>
      {openRouter && !matchingModels.length ? <Text accessibilityLiveRegion="polite" style={styles.note}>
        {text('No models match this search.', '没有匹配的模型。')}
      </Text> : null}
      {openRouter && matchingModels.length > MODEL_MENU_LIMIT ? <Text style={styles.note}>
        {text('Search to see more matching models.', '搜索可查看更多匹配的模型。')}
      </Text> : null}
    </View> : null}
    {verification && !models.length ? <Text selectable accessibilityLiveRegion="polite" style={styles.note}>
      {openRouter || cloud ? text(`The ${openRouter ? name : 'Ollama Cloud'} model list is empty. Test the connection again.`,
        `${openRouter ? name : 'Ollama Cloud'} 的模型列表为空。请重新测试连接。`) :
        text('Ollama returned no installed models. Install a model on the server and test the connection again.',
          'Ollama 没有返回已安装的模型。请在服务器上安装模型后重新测试连接。')}
    </Text> : null}
    {error ? <Text selectable accessibilityRole="alert" style={styles.error}>
      {typeof error === 'string' ? localizeError(error, language) : text(...error)}
    </Text> : null}
    {notice ? <Text selectable accessibilityLiveRegion="polite" style={styles.note}>{text(...notice)}</Text> : null}
    {canSave && needsSave ? <Text accessibilityLiveRegion="polite" style={styles.note}>
      {text(`Save ${name} Settings to use this connection in reports.`, `保存 ${name} 设置后即可使用此连接生成报告。`)}
    </Text> : null}
    <Pressable accessibilityRole="button" accessibilityState={{ busy: writing, disabled: !canSave }}
      disabled={!canSave} onPress={() => void changeSavedConfig('save')}
      style={[styles.button, styles.saveButton, !canSave && styles.disabled]}>
      <Text style={styles.primaryAction}>{text(`Save ${name} Settings`, `保存 ${name} 设置`)}</Text>
    </Pressable>
    {saved && active === false ? <Pressable accessibilityRole="button" accessibilityState={{ disabled: blocked }}
      disabled={blocked} onPress={() => void changeSavedConfig('activate')}
      style={[styles.button, styles.secondaryButton, blocked && styles.disabled]}>
      <Text style={styles.secondaryAction}>{text(`Use Saved ${name} Settings`, `使用已保存的 ${name} 设置`)}</Text>
    </Pressable> : null}
    {saved ? <Pressable accessibilityRole="button" accessibilityState={{ disabled: blocked }}
      disabled={blocked} onPress={() => void changeSavedConfig('remove')}
      style={[styles.button, blocked && styles.disabled]}>
      <Text style={styles.removeAction}>{text(`Remove ${name} Settings`, `移除 ${name} 设置`)}</Text>
    </Pressable> : null}
  </>;
}

const themedStyles = createThemedStyles(colors => ({
  group: { gap: spacing.sm },
  groupLabel: { color: colors.muted, fontSize: 13, paddingHorizontal: spacing.lg },
  card: { gap: spacing.lg },
  field: { gap: spacing.sm },
  label: { ...typography.label, color: colors.text, fontWeight: '600' },
  input: { minHeight: layout.touchTarget, paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    borderRadius: radii.control, borderCurve: 'continuous', color: colors.text, backgroundColor: colors.secondarySurface, fontSize: 16 },
  picker: { alignSelf: 'stretch' },
  note: { ...typography.label, color: colors.muted },
  saved: { ...typography.label, color: colors.positive },
  error: { ...typography.label, color: colors.danger },
  button: { minHeight: layout.touchTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.pill },
  saveButton: { backgroundColor: colors.accent },
  secondaryButton: { backgroundColor: colors.accentSurface },
  primaryAction: { color: colors.onAccent, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  secondaryAction: { color: colors.accent, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  removeAction: { color: colors.danger, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  disabled: { opacity: 0.5 },
}));
