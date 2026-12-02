import { Stack } from 'expo-router/stack';
import { TabStack } from '@/components/tab-stack';
import { useLanguage } from '@/stores/language';

export const unstable_settings = { anchor: 'index' };

export default function Layout() {
  const { text } = useLanguage();
  return <TabStack title={text('Dashboard', '概览')}>
    <Stack.Screen name="index" />
    <Stack.Screen name="reports/[reportId]" options={{ title: text('AI Report', 'AI 报告'), headerLargeTitleEnabled: false }} />
  </TabStack>;
}
