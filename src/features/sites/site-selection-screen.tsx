import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import { Settings2 } from 'lucide-react-native';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Site } from '@/api/rybbit/client';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { layout, spacing, typography } from '@/constants/theme';
import { localizeError } from '@/localization/errors';
import type { ConnectionProfile } from '@/storage/connection-config';
import { loadSiteCatalog } from '@/storage/selected-site';
import { useLanguage } from '@/stores/language';
import { useSession } from '@/stores/session';
import { SiteRow } from './site-row';

export default function SiteSelectionScreen() {
  const { text } = useLanguage();
  const { ready, connections } = useSession();
  if (!ready) return <ActivityIndicator accessibilityLabel={text('Loading connection', '正在加载连接')} />;
  if (!connections.length) return <Redirect href="/" />;
  return <ConnectedSiteSelection connections={connections} />;
}

type ConnectionResult = { sites: Site[]; loading: boolean; error?: string };

function ConnectedSiteSelection({ connections }: { connections: readonly ConnectionProfile[] }) {
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { connectionId, site, selectSite, syncSiteCatalog } = useSession();
  const router = useRouter();
  const [results, setResults] = useState<Partial<Record<string, ConnectionResult>>>({});
  const [selectionError, setSelectionError] = useState(false);
  const [selectingKey, setSelectingKey] = useState<string | null>(null);
  const busy = useRef(false);
  const focused = useRef(false);
  const siteRequest = useRef<AbortController | null>(null);
  const syncErrors = useRef(new Map<string, string>());
  const readSites = useCallback((refresh: boolean) => {
    siteRequest.current?.abort();
    const controller = new AbortController();
    siteRequest.current = controller;
    setResults(current => Object.fromEntries(connections.map(({ connectionId: id }) => [
      id, { sites: current[id]?.sites ?? [], loading: true },
    ])));
    setSelectionError(false);
    for (const { connectionId: id } of connections) {
      function update(result: Partial<ConnectionResult>) {
        if (!controller.signal.aborted) setResults(current => ({
          ...current, [id]: { sites: [], loading: true, ...current[id], ...result },
        }));
      }
      async function readConnectionSites() {
        if (!refresh) {
          const catalog = await loadSiteCatalog(id);
          if (controller.signal.aborted) return;
          update({ sites: catalog.sites });
          if (catalog.lastSyncedAtMs !== null) {
            syncErrors.current.delete(id);
            return;
          }
          const previousError = syncErrors.current.get(id);
          if (previousError) {
            update({ error: previousError });
            return;
          }
        }
        try {
          const sites = await syncSiteCatalog(id, controller.signal);
          if (!controller.signal.aborted) syncErrors.current.delete(id);
          update({ sites });
        } catch (issue) {
          if (!controller.signal.aborted) {
            const error = issue instanceof Error ? issue.message : 'Could not load sites.';
            syncErrors.current.set(id, error);
            update({ error });
          }
        }
      }
      void readConnectionSites()
        .catch(issue => update({ error: issue instanceof Error ? issue.message : 'Could not load sites.' }))
        .finally(() => update({ loading: false }));
    }
  }, [connections, syncSiteCatalog]);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    if (!busy.current) setSelectingKey(null);
    readSites(false);
    return () => {
      focused.current = false;
      siteRequest.current?.abort();
    };
  }, [readSites]));

  const rows = connections.flatMap(profile => {
    return (results[profile.connectionId]?.sites ?? []).map(
      site => ({ profile, site, key: `${profile.connectionId}:${site.id}` }),
    );
  });
  const errors = connections.flatMap(profile => {
    const message = results[profile.connectionId]?.error;
    return message ? [{ profile, message }] : [];
  });
  const loading = connections.some(profile => results[profile.connectionId]?.loading ?? true);
  const refreshDisabled = loading || selectingKey !== null;
  const showServer = connections.length > 1;

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <FlatList data={rows} keyExtractor={item => item.key} contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        ListHeaderComponent={<View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>{text('Select a site', '选择站点')}</Text>
          <Text style={styles.body}>{text('Choose the site you want to explore.', '选择要查看的站点。')}</Text>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: refreshDisabled, busy: loading }}
            disabled={refreshDisabled} onPress={() => readSites(true)}
            style={[styles.action, refreshDisabled && styles.disabled]}>
            <Text style={styles.link}>{text('Refresh sites', '刷新站点')}</Text>
          </Pressable>
        </View>}
        renderItem={({ item }) => <SiteRow site={item.site} serverUrl={item.profile.baseUrl} showServer={showServer}
          current={connectionId === item.profile.connectionId && site?.id === item.site.id}
          disabled={selectingKey !== null} selecting={selectingKey === item.key}
          onSelect={async () => {
            if (busy.current) return;
            busy.current = true;
            setSelectingKey(item.key);
            setSelectionError(false);
            try {
              await selectSite(item.site, item.profile.connectionId);
              if (focused.current) router.dismissTo('/(tabs)/overview');
            } catch {
              if (focused.current) setSelectionError(true);
            } finally {
              busy.current = false;
              if (focused.current) setSelectingKey(null);
            }
          }} />}
        ListEmptyComponent={<View style={styles.empty}>
          {loading ? <LoadingSkeleton variant="sites" label={text('Loading your sites…', '正在加载站点…')} /> :
            errors.length === 0 ? <Text selectable style={styles.body}>
              {text(
                'No sites are available. Create a site in Rybbit or check your API key permissions, then refresh.',
                '没有可用的站点。请在 Rybbit 中创建站点或检查 API 密钥权限，然后刷新。',
              )}
            </Text> : null}
        </View>}
        ListFooterComponent={<View style={styles.footer}>
          {loading && rows.length > 0 ? <ActivityIndicator accessibilityLabel={text('Loading your sites…', '正在加载站点…')} /> : null}
          {errors.map(({ profile, message }) => <Text key={profile.connectionId} selectable accessibilityRole="alert" style={styles.error}>
            {showServer ? `${profile.baseUrl}\n` : null}{localizeError(message, language)}
          </Text>)}
          {selectionError ? <Text accessibilityRole="alert" style={styles.error}>
            {text('Could not remember this site. Please try again.', '无法保存此站点选择，请重试。')}
          </Text> : null}
          <Pressable accessibilityRole="button" disabled={selectingKey !== null} onPress={() => router.navigate('/connect')} style={styles.edit}>
            <Settings2 size={18} color={colors.accent} accessible={false} />
            <Text style={styles.link}>{text('Connection setup', '连接设置')}</Text>
          </Pressable>
        </View>} />
    </SafeAreaView>
  );
}

const themedStyles = createThemedStyles(colors => ({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, width: '100%', maxWidth: layout.contentWidth, alignSelf: 'center', padding: layout.screenPadding, gap: spacing.md },
  header: { gap: 12, paddingTop: 12, paddingBottom: 12 },
  title: { ...typography.title, color: colors.text },
  body: { color: colors.muted, fontSize: 14, lineHeight: 22 },
  edit: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48 },
  empty: { paddingVertical: 24, gap: 16 },
  footer: { gap: spacing.sm },
  error: { color: colors.danger, fontSize: 14, lineHeight: 22 },
  action: { minHeight: layout.touchTarget, alignSelf: 'flex-start', justifyContent: 'center' },
  disabled: { opacity: 0.55 },
  link: { color: colors.accent, fontSize: 16, fontWeight: '600' },
}));
