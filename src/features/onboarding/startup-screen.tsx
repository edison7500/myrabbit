import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text } from 'react-native';
import { Screen } from '@/components/screen';

import { localizeError } from '@/localization/errors';
import { loadSiteCatalog } from '@/storage/selected-site';
import { useLanguage } from '@/stores/language';
import { useSession } from '@/stores/session';

export default function StartupScreen() {
  const { language, text } = useLanguage();
  const { scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { ready, serverUrl, connectionId, connections, site, selectSite, syncSiteCatalog } = useSession();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  const readSites = useCallback((refresh: boolean) => {
    request.current?.abort();
    if (!ready || !connectionId || site) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError('');
    async function openFirstSite(id: string) {
      const catalog = refresh ? null : await loadSiteCatalog(id);
      if (controller.signal.aborted) return;
      const sites = catalog && (catalog.sites.length > 0 || catalog.lastSyncedAtMs !== null)
        ? catalog.sites
        : await syncSiteCatalog(id, controller.signal);
      if (!controller.signal.aborted && sites.length > 0) await selectSite(sites[0]);
    }
    void openFirstSite(connectionId).catch(issue => {
      if (!controller.signal.aborted) setError(issue instanceof Error ? issue.message : 'Could not load sites. Please try again.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
  }, [ready, connectionId, site, selectSite, syncSiteCatalog]);
  useFocusEffect(useCallback(() => {
    readSites(false);
    return () => request.current?.abort();
  }, [readSites]));

  if (!ready) return <ActivityIndicator accessibilityLabel={text('Loading connection', '正在加载连接')} />;
  if (site && serverUrl) return <Redirect href="/(tabs)/overview" />;
  if (serverUrl && loading) return <ActivityIndicator accessibilityLabel={text('Opening your Dashboard', '正在打开概览')} style={styles.loading} />;
  const hasSavedConnections = connections.length > 0;
  return <Screen title={error ? text('Could not open Dashboard', '无法打开概览') : serverUrl ? text('No sites yet', '暂无站点') : 'MyRabbit'}
    description={error ? text(
      'Your connection is saved. Retry loading your sites or check the connection settings.',
      '连接已保存。请重新加载站点或检查连接设置。',
    ) : serverUrl ? text(
      'Your connection is saved. Create a site in Rybbit or check your API key permissions, then try again.',
      '连接已保存。请在 Rybbit 中创建站点或检查 API 密钥权限，然后重试。',
    ) : hasSavedConnections ? text('Choose a saved Rybbit connection to view your analytics.', '选择已保存的 Rybbit 连接以查看分析数据。')
      : text('Add a Rybbit connection to view your analytics.', '添加 Rybbit 连接以查看分析数据。')}>
    {serverUrl ? <Text selectable style={styles.server}>{serverUrl}</Text> : null}
    {error ? <Text accessibilityRole="alert" selectable style={styles.error}>{localizeError(error, language)}</Text> : null}
    {serverUrl ? <Pressable accessibilityRole="button" onPress={() => readSites(true)} style={styles.secondary}>
      <Text style={styles.link}>{error ? text('Try again', '重试') : text('Refresh sites', '刷新站点')}</Text>
    </Pressable> : null}
    <Pressable accessibilityRole="button" onPress={() => {
      if (hasSavedConnections) router.push('/connect');
      else router.push({ pathname: '/connection-form', params: { action: 'add' } });
    }}
      style={({ pressed }) => [styles.button, pressed && { opacity: 0.65 }]}>
      <Text style={styles.label}>{hasSavedConnections ? text('Connection setup', '连接设置') : text('Add connection', '添加连接')}</Text>
    </Pressable>
    {serverUrl ? <Pressable accessibilityRole="button" onPress={() => router.push('/sites')} style={styles.secondary}>
      <Text style={styles.link}>{text('Manage sites', '管理站点')}</Text>
    </Pressable> : null}
  </Screen>;
}

const themedStyles = createThemedStyles(colors => ({
  loading: { flex: 1, backgroundColor: colors.background },
  button: { minHeight: 52, padding: 16, alignItems: 'center', justifyContent: 'center', borderRadius: 26, backgroundColor: colors.accent },
  label: { color: colors.onAccent, fontSize: 17, fontWeight: '600' },
  server: { color: colors.muted, fontSize: 14, lineHeight: 22 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 22 },
  secondary: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  link: { color: colors.accent, fontSize: 16, fontWeight: '600' },
}));
