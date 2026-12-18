import { memo, useState, type ComponentType, type PropsWithChildren } from 'react';
import { Text, View } from 'react-native';
import { Circle, Path, Svg } from 'react-native-svg';

import type { RankingItem } from '@/api/rybbit/explore-charts';
import { mapColors } from '@/constants/theme';
import { createThemedStyles } from '@/constants/themed-styles';
import { useLanguage, type Language } from '@/stores/language';
import { useTheme } from '@/stores/theme';
import { countryMarkers, countryPaths, mapHeight, mapWidth } from './country-paths';

function countryCode(item: RankingItem) {
  return item.value.trim().toUpperCase();
}

export function canPlotCountry(item: RankingItem) {
  const code = countryCode(item);
  return item.count > 0 && (Object.hasOwn(countryPaths, code) || Object.hasOwn(countryMarkers, code));
}

const outlines = Object.entries(countryPaths);
const markers = Object.entries(countryMarkers);

// Rybbit Web's country layer uses a power scale from 5% to 80% opacity.
function sessionOpacity(fraction: number) {
  return 0.05 + 0.75 * fraction ** 0.4;
}

function StaticMap({ children }: PropsWithChildren) {
  return <Svg width="100%" height="100%" viewBox={`0 0 ${mapWidth} ${mapHeight}`}>{children}</Svg>;
}

export const CountryMap = memo(function CountryMap({ items, label, viewport: Viewport = StaticMap }: {
  viewport?: ComponentType<PropsWithChildren>;
  items: RankingItem[];
  label: (code: string, kind: 'country', language: Language) => string;
}) {
  const { scheme } = useTheme();
  const { language, text } = useLanguage();
  const styles = themedStyles[scheme];
  const [selection, setSelection] = useState<string | null>(null);
  const countries = new Map<string, RankingItem>();
  for (const item of items) {
    if (canPlotCountry(item) && !countries.has(countryCode(item))) countries.set(countryCode(item), item);
  }
  const maximum = items.reduce((max, item) => Math.max(max, item.count), 1);
  const selected = selection ? countries.get(selection) : undefined;
  const describe = (code: string, item: RankingItem) => {
    const count = item.count.toLocaleString(language);
    const share = item.percentage === undefined ? '' : ` · ${item.percentage.toLocaleString(language)}%`;
    const name = label(code, 'country', language);
    return text(`${name} · ${count} sessions`, `${name} · ${count} 次会话`) + share;
  };
  function appearance(code: string) {
    const item = countries.get(code);
    if (!item) return { fill: mapColors.noData, fillOpacity: 0.3, stroke: mapColors.noData, strokeOpacity: 0.5 };
    const opacity = sessionOpacity(item.count / maximum);
    return {
      fill: mapColors.sessions,
      fillOpacity: selection === code ? opacity + 0.2 : opacity,
      stroke: mapColors.sessions,
      strokeOpacity: opacity,
      accessible: true,
      accessibilityLabel: describe(code, item),
      onPress: () => setSelection(code === selection ? null : code),
    };
  }

  return <View style={styles.map}>
    <View style={{ width: '100%', aspectRatio: mapWidth / mapHeight }}>
      <Viewport>
        {outlines.map(([code, path]) => <Path key={code} d={path} strokeWidth={8} strokeLinejoin="round"
          fillRule="evenodd" {...appearance(code)} accessible={countries.has(code) && !countryMarkers[code]} />)}
        {markers.map(([code, [cx, cy]]) => countries.has(code)
          ? <Circle key={code} cx={cx} cy={cy} r={20} strokeWidth={6} {...appearance(code)} /> : null)}
      </Viewport>
    </View>
    <View style={styles.legend}>
      <Text style={styles.label}>{text('Fewer sessions', '会话少')}</Text>
      {[0.01, 0.08, 0.25, 0.55, 1].map(value => <View key={value} style={[styles.swatch, { opacity: sessionOpacity(value) }]} />)}
      <Text style={styles.label}>{text('More', '多')}</Text>
    </View>
    {selected ? (
      <Text selectable accessibilityLiveRegion="polite" style={[styles.label, styles.selected]}>
        {describe(countryCode(selected), selected)}
      </Text>
    ) : null}
  </View>;
});

const themedStyles = createThemedStyles(colors => ({
  map: { gap: 12 },
  legend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  label: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  swatch: { width: 16, height: 10, borderRadius: 2, backgroundColor: mapColors.sessions },
  selected: { color: colors.text, fontWeight: '600', fontVariant: ['tabular-nums'] },
}));
