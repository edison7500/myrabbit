import { Redirect, useSegments } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { ActivityIndicator } from 'react-native';
import { MainTabs } from '@/components/main-tabs';
import { useLanguage } from '@/stores/language';
import { useSession } from '@/stores/session';

export default function MainLayout() {
  const segments = useSegments();
  const { text } = useLanguage();
  const titles: Record<string, string> = {
    overview: text('Dashboard', '概览'),
    realtime: text('Realtime', '实时'),
    explore: text('Explore', '探索'),
    settings: text('Settings', '设置'),
  };
  const title = segments.reduce((current, segment) => titles[segment] ?? current, titles.overview);
  const headerShown = process.env.EXPO_OS !== 'ios' && !segments.some(segment => segment === 'overview' || segment === 'realtime' || segment === 'settings');
  const { ready, serverUrl, site } = useSession();
  if (!ready) return <ActivityIndicator accessibilityLabel={text('Loading connection', '正在加载连接')} />;
  if (!serverUrl) return <Redirect href="/connect" />;
  if (!site) return <Redirect href="/sites" />;
  return <>
    <Stack.Screen options={{ title, headerShown }} />
    <MainTabs />
  </>;
}
