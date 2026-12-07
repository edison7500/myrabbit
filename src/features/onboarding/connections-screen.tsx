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
import type { ConnectionProfile } from '@/storage/connection-config';
import { useLanguage } from '@/stores/language';

type ConnectionAction = 'switch' | 'remove';

export default function ConnectionsScreen() {
  const { language, text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { ready, connections, connectionId, removeConnection, switchConnection } = useSession();
  const router = useRouter();
  const [pending, setPending] = useState<{ action: ConnectionAction; connectionId: string } | null>(null);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function changeConnection(profile: ConnectionProfile, action: ConnectionAction) {
    if (busy.current) return;
    busy.current = true;
    try {
      if (action === 'remove' && (!await confirmConnectionRemoval(profile.baseUrl, text) || !mounted.current)) return;
      setPending({ action, connectionId: profile.connectionId });
      setError('');
      if (action === 'remove') await removeConnection(profile.connectionId);
      else await switchConnection(profile.connectionId);
      if (mounted.current && (action === 'switch' || connections.length === 1)) router.dismissTo('/');
    } catch {
      if (mounted.current) setError(action === 'remove'
        ? 'Could not remove the saved connection from this device. Please try again.'
        : 'Could not switch connections. Please try again.');
    } finally {
      busy.current = false;
      if (mounted.current) setPending(null);
    }
  }

  return <Screen navigationHeader title={text('Connection setup', '连接设置')}
    description={connections.length ? text('Tap a connection to edit its settings.', '点按连接可编辑其设置。') : null}>
    <View style={styles.connections}>
      {!ready ? <ActivityIndicator accessibilityLabel={text('Loading connections', '正在加载连接')} /> : connections.length ? <>
        {connections.map(profile => <ConnectionRow key={profile.connectionId} serverUrl={profile.baseUrl} mode={profile.mode}
          current={profile.connectionId === connectionId} disabled={pending !== null}
          removing={pending?.action === 'remove' && pending.connectionId === profile.connectionId}
          switching={pending?.action === 'switch' && pending.connectionId === profile.connectionId}
          onEdit={() => {
            if (!busy.current) router.push({ pathname: '/connection-form', params: { connectionId: profile.connectionId } });
          }}
          onSwitch={() => { void changeConnection(profile, 'switch'); }}
          onRemove={() => { void changeConnection(profile, 'remove'); }} />)}
        {process.env.EXPO_OS !== 'web' ? <Text style={styles.note}>{text(
          'Swipe left to remove a connection from this device. Rybbit sites and data are kept.',
          '向左滑动可从此设备移除连接。Rybbit 站点和数据会保留。',
        )}</Text> : null}
      </> : <Text style={styles.note}>{text('No saved connection yet. Add a connection to get started.', '还没有保存的连接。请先添加连接。')}</Text>}
      {error ? <Text selectable accessibilityRole="alert" style={styles.error}>{localizeError(error, language)}</Text> : null}
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={text('Add connection', '添加连接')} disabled={!ready || pending !== null}
      onPress={() => { if (!busy.current) router.push({ pathname: '/connection-form', params: { action: 'add' } }); }}
      style={({ pressed }) => [styles.add, { opacity: !ready || pending ? 0.4 : pressed ? 0.65 : 1 }]}>
      <Text style={styles.addLabel}>{text('Add connection', '添加连接')}</Text><Plus size={20} color={colors.onAccent} accessible={false} />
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
