import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import { useNavigation, useRouter } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { X } from 'lucide-react-native';
import { ActivityIndicator, Platform, Pressable } from 'react-native';

import { useLanguage } from '@/stores/language';
import { useSession } from '@/stores/session';

export default function SettingsModalLayout() {
  const { text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  const { ready, site } = useSession();
  const parent = useNavigation('/');
  const router = useRouter();
  if (!ready) return <ActivityIndicator accessibilityLabel={text('Loading connection', '正在加载连接')} />;

  function close() {
    if (site && parent.canGoBack()) parent.goBack();
    else router.dismissTo('/');
  }

  const renderClose = () => <Pressable accessibilityRole="button" accessibilityLabel={text('Close settings', '关闭设置')}
    onPress={close} style={({ pressed }) => [styles.close, pressed && { opacity: 0.65 }]}>
    <X size={20} color={process.env.EXPO_OS === 'ios' ? colors.text : colors.muted} accessible={false} />
  </Pressable>;

  return <>
    <Stack.Screen options={{ gestureEnabled: site !== null }} />
    <Stack screenOptions={{
      orientation: 'portrait',
      presentation: 'card',
      headerStyle: { backgroundColor: process.env.EXPO_OS === 'ios' ? 'transparent' : colors.background },
      ...(process.env.EXPO_OS === 'ios' ? { headerTransparent: true,
        headerBlurEffect: Number.parseInt(String(Platform.Version), 10) >= 26 ? 'none' as const : 'systemChromeMaterial' as const,
        unstable_headerRightItems: () => [{ type: 'custom' as const, element: renderClose() }],
      } : {}),
      contentStyle: { backgroundColor: colors.background },
      headerTintColor: colors.accent,
      headerTitleStyle: { color: colors.text },
      headerShadowVisible: false,
      headerBackButtonDisplayMode: 'minimal',
      headerRight: renderClose,
    }}>
      <Stack.Screen name="connect" options={{ title: text('Connection setup', '连接设置') }} />
      <Stack.Screen name="connection-form" options={{ title: text('Connect to Rybbit', '连接到 Rybbit') }} />
      <Stack.Screen name="sites" options={{ title: text('Sites', '站点') }} />
    </Stack>
  </>;
}

const themedStyles = createThemedStyles(colors => ({
  close: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
}));
