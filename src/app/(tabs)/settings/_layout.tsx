import { Stack } from 'expo-router/stack';
import { TabStack } from '@/components/tab-stack';
import { useLanguage } from '@/stores/language';

export const unstable_settings = { initialRouteName: 'index' };

export default function Layout() {
  const { text } = useLanguage();
  return <TabStack title={text('Settings', '设置')}>
    <Stack.Screen name="index" />
    <Stack.Screen name="theme" options={{ title: text('Theme', '主题') }} />
    <Stack.Screen name="language" options={{ title: text('Language', '语言') }} />
    <Stack.Screen name="ai-provider/index" options={{ title: text('AI Provider', 'AI 服务提供商') }} />
    <Stack.Screen name="ai-provider/ollama" options={{ title: 'Ollama' }} />
    <Stack.Screen name="ai-provider/openrouter" options={{ title: 'OpenRouter' }} />
    <Stack.Screen name="ai-provider/custom" options={{ title: text('Custom', '自定义') }} />
  </TabStack>;
}
