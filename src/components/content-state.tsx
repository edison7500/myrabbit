import { useLanguage } from '@/stores/language';
import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';
import { Pressable, Text } from 'react-native';
import { radii, spacing, typography } from '@/constants/theme';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { Surface } from '@/components/analytics-ui';

type Props = { message?: string; onRetry?: () => void };
function State({ title, message, onRetry, isError = false }: Props & { title: string; isError?: boolean }) {
  const { text } = useLanguage();
  const { colors, scheme } = useTheme();
  const styles = themedStyles[scheme];
  return <Surface style={styles.state}>
    <Text accessibilityRole={isError ? 'alert' : 'header'} style={styles.title}>{title}</Text>
    {message ? <Text selectable style={styles.message}>{message}</Text> : null}
    {onRetry ? <Pressable accessibilityRole="button" onPress={onRetry} style={({ pressed }) => [styles.retry, pressed && { opacity: 0.7 }]}>
      <Text style={{ color: colors.accent, fontWeight: '600' }}>{text('Try again', '重试')}</Text>
    </Pressable> : null}
  </Surface>;
}
export function LoadingState({ message, variant = 'list' }: { message?: string; variant?: 'cards' | 'chart' | 'list' | 'realtime' | 'sites' | 'summary' }) {
  return <LoadingSkeleton variant={variant} label={message} />;
}
export function ErrorState({ message, onRetry }: Props) {
  const { text } = useLanguage();
  return <State isError title={text('Unable to load data', '无法加载数据')} message={message} onRetry={onRetry} />;
}
export function EmptyState({ message }: Props) {
  const { text } = useLanguage();
  return <State title={text('No data yet', '暂无数据')} message={message ?? text('No data is available yet.', '目前没有可用数据。')} />;
}

const themedStyles = createThemedStyles(colors => ({
  state: { padding: spacing.xxl, gap: spacing.md, alignItems: 'center' },
  title: { color: colors.text, fontSize: 17, fontWeight: '600', textAlign: 'center' },
  message: { ...typography.label, color: colors.muted, textAlign: 'center' },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.xl, backgroundColor: colors.accentSurface, borderRadius: radii.pill },
}));
