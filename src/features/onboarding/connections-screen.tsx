import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import { useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Screen } from '@/components/screen';

import { useSession } from '@/stores/session';
import { ConnectionRow } from '@/features/sites/connection-row';
import { confirmConnectionRemoval } from '@/features/sites/confirm-connection-removal';
import { localizeError } from '@/localization/errors';
import { useLanguage } from '@/stores/language';

export default function ConnectionsScreen() {
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { ready, serverUrl, disconnect } = useSession();
  const router = useRouter();
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function removeConnection() {
    if (busy.current || !serverUrl) return;
    busy.current = true;
    try {
      if (!await confirmConnectionRemoval(serverUrl, text) || !mounted.current) return;
      setRemoving(true);
      setError('');
      await disconnect();
      if (mounted.current) router.dismissTo('/');
    } catch {
      if (mounted.current) setError('Could not remove the saved connection from this device. Please try again.');
    } finally {
      busy.current = false;
      if (mounted.current) setRemoving(false);
    }
  }

  return <Screen navigationHeader title={text('Connection setup', '连接设置')} description={text('Manage your Rybbit connection.', '管理你的 Rybbit 连接。')}>
    <View style={styles.connections}>
      {!ready ? <ActivityIndicator accessibilityLabel={text('Loading connection', '正在加载连接')} /> : serverUrl ? <>
        <ConnectionRow serverUrl={serverUrl} disabled={removing} removing={removing}
          onEdit={() => { if (!busy.current) router.push('/connection-form'); }}
          onRemove={() => { void removeConnection(); }} />
        <Text style={styles.note}>{text(
          'Swipe left on the saved connection to remove its API URL and key from this device. Rybbit sites and data are kept.',
          '向左滑动已保存的连接，即可从此设备移除其 API 地址和密钥。Rybbit 站点和数据会保留。',
        )}</Text>
      </> : <Text style={styles.note}>{text('No saved connection yet. Add a connection to get started.', '还没有保存的连接。请先添加连接。')}</Text>}
      {error ? <Text selectable accessibilityRole="alert" style={styles.error}>{localizeError(error, language)}</Text> : null}
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={text('Add connection', '添加连接')} disabled={!ready || removing}
      onPress={() => { if (!busy.current) router.push({ pathname: '/connection-form', params: { action: 'add' } }); }}
      style={({ pressed }) => [styles.add, { opacity: !ready || removing ? 0.4 : pressed ? 0.65 : 1 }]}>
      <Text style={styles.addLabel}>{text('Add', '添加')}</Text><Plus size={20} color={colors.onAccent} accessible={false} />
    </Pressable>
  </Screen>;
}

const themedStyles = createThemedStyles(colors => ({
  connections: { gap: 12 },
  note: { color: colors.muted, fontSize: 14, lineHeight: 22 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 22 },
  add: { minHeight: 54, borderRadius: 999, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  addLabel: { color: colors.onAccent, fontSize: 17, fontWeight: '600' },
}));
