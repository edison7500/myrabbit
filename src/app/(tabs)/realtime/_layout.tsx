import { Stack } from 'expo-router/stack';
import { TabStack } from '@/components/tab-stack';
import { useLanguage } from '@/stores/language';

export const unstable_settings = { anchor: 'index' };

export default function Layout() {
  const { text } = useLanguage();
  return <TabStack title={text('Realtime', '实时')}>
    <Stack.Screen name="index" />
    <Stack.Screen name="visitors/[visitorId]" options={{ title: text('Visitor Details', '访客详情'), headerLargeTitleEnabled: false }} />
    <Stack.Screen name="sessions/[sessionId]" options={{ title: text('Session Details', '会话详情'), headerLargeTitleEnabled: false }} />
  </TabStack>;
}
