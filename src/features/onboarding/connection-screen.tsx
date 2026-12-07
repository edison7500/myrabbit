import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import { ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react-native';
import { Host, Picker, Row, Spacer, Text as NativeText } from '@expo/ui';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSession } from '@/stores/session';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { ConnectionTestGate } from './connection-test';

import { Screen } from '@/components/screen';
import { radii } from '@/constants/theme';
import { localizeError } from '@/localization/errors';
import { CLOUD_URL, loadConnection, type HostingMode } from '@/storage/connection';
import { useLanguage } from '@/stores/language';

export default function ConnectionScreen() {
  const { connectionId } = useLocalSearchParams<{ connectionId?: string }>();
  const replaceId = typeof connectionId === 'string' ? connectionId : undefined;
  return <ConnectionForm key={replaceId ?? 'add'} replaceId={replaceId} />;
}

function ConnectionForm({ replaceId }: { replaceId?: string }) {
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const router = useRouter();
  const { connections, saveConnection } = useSession();
  const profile = connections.find(connection => connection.connectionId === replaceId);
  const [mode, setMode] = useState<HostingMode>(profile?.mode ?? 'cloud');
  const [selfHostUrl, setSelfHostUrl] = useState(profile?.mode === 'self-host' ? profile.baseUrl : '');
  const [keys, setKeys] = useState({ cloud: '', 'self-host': '' });
  const [showKey, setShowKey] = useState(false);
  const [loading, setLoading] = useState(!!replaceId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [testing, setTesting] = useState(false);
  const [success, setSuccess] = useState<'available' | 'empty' | null>(null);
  const [gate] = useState(() => new ConnectionTestGate());
  const mounted = useRef(true);
  const testingRef = useRef(false);
  const savingRef = useRef(false);
  const keyInput = useRef<TextInput>(null);
  const baseUrl = mode === 'cloud' ? CLOUD_URL : selfHostUrl;
  const apiKey = keys[mode];
  const serverLabel = text('Server URL', '服务器地址');
  const apiKeyLabel = text('API Key', 'API 密钥');

  useEffect(() => {
    let active = true;
    mounted.current = true;
    if (replaceId) {
      loadConnection(replaceId).then((config) => {
        if (!active) return;
        if (!config) throw new Error('Missing saved configuration.');
        setMode(config.mode);
        if (config.mode === 'self-host') setSelfHostUrl(config.baseUrl);
        setKeys((current) => ({ ...current, [config.mode]: config.apiKey }));
      }).catch(() => {
        if (active) setError('Could not load your saved configuration. Please enter it again.');
      }).finally(() => {
        if (active) setLoading(false);
      });
    }
    return () => { active = false; mounted.current = false; gate.invalidate(); };
  }, [replaceId, gate]);

  function clearFeedback() {
    gate.invalidate();
    testingRef.current = false;
    setTesting(false);
    setSuccess(null);
    setError('');
  }

  async function test() {
    if (testingRef.current || savingRef.current || loading) return;
    setError('');
    setSuccess(null);
    testingRef.current = true;
    setTesting(true);
    try {
      const result = await gate.test({ mode, baseUrl, apiKey });
      if (!mounted.current || !result) return;
      setSuccess(result.organizationCount ? 'available' : 'empty');
    } catch (issue) {
      if (mounted.current && !(issue instanceof Error && issue.name === 'AbortError')) {
        setError(issue instanceof Error ? issue.message : 'Unknown connection error. Please try again.');
      }
    } finally {
      testingRef.current = false;
      if (mounted.current) setTesting(false);
    }
  }

  async function save() {
    if (savingRef.current || testingRef.current || loading || !success) return;
    setError('');
    savingRef.current = true;
    setSaving(true);
    try {
      await gate.save({ mode, baseUrl, apiKey }, config => saveConnection(config, replaceId));
      if (!mounted.current) return;
      setShowKey(false);
      router.dismissTo('/');
    } catch {
      if (mounted.current) setError('Could not save your configuration. Please try again.');
    } finally {
      savingRef.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  return (
    <Screen navigationHeader title={text('Connect to Rybbit', '连接到 Rybbit')}
      description={text('Your analytics, on your own terms. Choose where your Rybbit lives.', '选择你使用的 Rybbit 服务。')}>
      <View style={styles.card}>
        <Host matchContents={{ vertical: true }} colorScheme={scheme} seedColor={colors.accent} style={{ width: '100%' }}>
          <Row alignment="center" spacing={12}>
            <NativeText textStyle={{ color: colors.text, fontSize: 16, fontWeight: '600' }}>{text('Hosting', '托管方式')}</NativeText>
            <Spacer flexible />
            <Picker selectedValue={mode} enabled={!loading && !saving && !testing} onValueChange={(value: HostingMode) => {
              setMode(value);
              setShowKey(false);
              clearFeedback();
            }}>
              <Picker.Item label={text('Cloud', '云服务')} value="cloud" />
              <Picker.Item label={text('Self-host', '自托管')} value="self-host" />
            </Picker>
          </Row>
        </Host>
        <Text style={styles.note}>{mode === 'cloud'
          ? text('Use the official Rybbit Cloud service.', '使用 Rybbit 官方云服务。')
          : text('Connect to your own Rybbit installation.', '连接到你自行部署的 Rybbit。')}</Text>
        <View style={styles.field}>
          <Text style={styles.label}>{serverLabel}</Text>
          <TextInput accessibilityLabel={serverLabel} style={[styles.input, mode === 'cloud' && styles.readOnly]} value={baseUrl}
            editable={mode === 'self-host' && !loading && !saving && !testing} onChangeText={(value) => { setSelfHostUrl(value); clearFeedback(); }}
            placeholder="https://analytics.example.com" placeholderTextColor={colors.muted} keyboardType="url" keyboardAppearance={scheme} selectionColor={colors.accent}
            autoCapitalize="none" autoCorrect={false} autoComplete="off" returnKeyType="next" onSubmitEditing={() => keyInput.current?.focus()} />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>{apiKeyLabel}</Text>
          <View style={styles.keyRow}>
            <TextInput ref={keyInput} accessibilityLabel={apiKeyLabel} style={styles.keyInput} value={apiKey}
              editable={!loading && !saving && !testing} onChangeText={(value) => { setKeys((current) => ({ ...current, [mode]: value })); clearFeedback(); }}
              placeholder={text('Enter your API key', '输入 API 密钥')} placeholderTextColor={colors.muted} secureTextEntry={!showKey} keyboardAppearance={scheme} selectionColor={colors.accent}
              autoCapitalize="none" autoCorrect={false} autoComplete="off" returnKeyType="done" onSubmitEditing={test} />
            <Pressable accessibilityRole="button" accessibilityLabel={showKey ? text('Hide API key', '隐藏 API 密钥') : text('Show API key', '显示 API 密钥')}
              onPress={() => setShowKey(!showKey)} style={styles.showButton}>
              {showKey ? <EyeOff size={20} color={colors.muted} accessible={false} /> : <Eye size={20} color={colors.muted} accessible={false} />}
            </Pressable>
          </View>
          <Text style={styles.note}>{text('Create an API key in your Rybbit dashboard settings.', '在 Rybbit 仪表盘设置中创建 API 密钥。')}</Text>
        </View>
        {loading ? <ActivityIndicator color={colors.accent} accessibilityLabel={text('Loading configuration', '正在加载配置')} /> : null}
        {error ? <Text selectable accessibilityRole="alert" style={styles.error}>{localizeError(error, language)}</Text> : null}
        {success ? <Text selectable accessibilityLiveRegion="polite" style={styles.success}>
          {success === 'available' ? text('Connection verified. Ready to save.', '连接验证成功，可以保存。')
            : text('Connection verified. No accessible organizations yet.', '连接验证成功，暂无可访问的组织。')}
        </Text> : null}
        <Pressable accessibilityRole="button" disabled={loading || saving || testing}
          accessibilityState={{ disabled: loading || saving || testing, busy: testing }} onPress={test}
          style={[styles.button, styles.testButton, (loading || saving || testing) && { opacity: 0.6 }]}>
          {testing ? <ActivityIndicator color={colors.accent} accessibilityLabel={text('Testing connection', '正在测试连接')} /> : null}
          <Text style={[styles.buttonText, { color: colors.accent }]}>{testing ? text('Testing connection…', '正在测试连接…') : text('Test Connection', '测试连接')}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={!success || loading || saving || testing}
          accessibilityState={{ disabled: !success || loading || saving || testing, busy: saving }} onPress={save}
          style={[styles.button, (!success || loading || saving || testing) && { opacity: 0.4 }]}>
          <Text style={styles.buttonText}>{saving ? text('Saving…', '正在保存…') : text('Save & Continue', '保存并继续')}</Text>
          {!saving ? <ArrowRight size={20} color={colors.onAccent} accessible={false} /> : null}
        </Pressable>
        <View style={styles.privacy}>
          <ShieldCheck size={18} color={colors.muted} accessible={false} />
          <Text style={[styles.note, { flex: 1 }]}>
            {process.env.EXPO_OS === 'web'
              ? text('For this browser preview, your key stays in memory and is cleared on refresh.', '在浏览器预览中，密钥仅保存在内存中，刷新后会清除。')
              : text('Your API key is stored securely on this device.', '你的 API 密钥会安全地保存在此设备上。')}
          </Text>
        </View>
      </View>
    </Screen>
  );
}

const themedStyles = createThemedStyles(colors => ({
  card: { backgroundColor: colors.surface, borderRadius: radii.card, borderCurve: 'continuous', padding: 20, gap: 20 },
  field: { gap: 9 },
  label: { color: colors.text, fontSize: 15, fontWeight: '600' },
  input: { minHeight: 52, backgroundColor: colors.secondarySurface, borderRadius: 16, paddingHorizontal: 14, color: colors.text, fontSize: 17 },
  readOnly: { backgroundColor: colors.background, color: colors.muted },
  keyRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.secondarySurface, borderRadius: 16 },
  keyInput: { flex: 1, minWidth: 0, minHeight: 52, paddingHorizontal: 14, color: colors.text, fontSize: 17 },
  showButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14 },
  showText: { color: colors.accent, fontWeight: '600' },
  note: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 21 },
  success: { color: colors.positive, fontSize: 14, lineHeight: 21 },
  privacy: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  button: { flexDirection: 'row', gap: 10, minHeight: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 999, backgroundColor: colors.accent },
  buttonText: { color: colors.onAccent, fontSize: 16, fontWeight: '600' },
  testButton: { backgroundColor: colors.accentSurface },
  link: { color: colors.accent, fontSize: 16, fontWeight: '600', paddingVertical: 8 },
}));
