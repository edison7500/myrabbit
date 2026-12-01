import { Slot } from 'expo-router';
import { Stack } from 'expo-router/stack';
import type { PropsWithChildren } from 'react';
import { useTheme } from '@/stores/theme';

// Single-screen tabs use the parent header. Tabs with detail routes own their history and header.
export function TabStack({ title, children }: PropsWithChildren<{ title: string }>) {
  const { colors } = useTheme();
  if (!children) return <Slot />;
  return <Stack screenOptions={{
    title,
    orientation: 'portrait',
    headerStyle: { backgroundColor: colors.background },
    headerTintColor: colors.accent,
    headerBackButtonDisplayMode: 'minimal',
    headerTitleStyle: { color: colors.text },
    headerShadowVisible: false,
    contentStyle: { backgroundColor: colors.background },
  }}>
    {children}
  </Stack>;
}
