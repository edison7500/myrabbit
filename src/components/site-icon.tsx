import { duckDuckGoFaviconUrl } from '@/api/favicon';
import { useTheme } from '@/stores/theme';
import { Image } from 'expo-image';
import { Globe } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';

type Props = {
  domain?: string;
  size: number;
  fallbackSize?: number;
  fallback?: ReactNode;
};

export function SiteIcon({ domain, ...props }: Props) {
  const uri = domain ? duckDuckGoFaviconUrl(domain) : null;
  return <Favicon key={uri} uri={uri} {...props} />;
}

function Favicon({ uri, size, fallbackSize = size, fallback }: Omit<Props, 'domain'> & { uri: string | null }) {
  const { colors } = useTheme();
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading');

  useEffect(() => {
    if (!uri || status !== 'loading') return;
    const timeout = setTimeout(() => setStatus(current => current === 'loading' ? 'failed' : current), 10_000);
    return () => clearTimeout(timeout);
  }, [uri, status]);

  const loaded = status === 'loaded';
  return <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
    {!loaded && (fallback ?? <Globe size={fallbackSize} color={colors.accent} accessible={false} />)}
    {/* A plain image source works on web without a cross-origin fetch. */}
    {uri && status !== 'failed' ? <Image source={{ uri }}
      style={{ position: 'absolute', width: size, height: size, borderRadius: 6, opacity: loaded ? 1 : 0 }}
      contentFit="contain" cachePolicy="memory-disk" accessible={false}
      onLoad={() => setStatus(current => current === 'loading' ? 'loaded' : current)} onError={() => setStatus('failed')} /> : null}
  </View>;
}
