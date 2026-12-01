import { useMemo, type ReactNode } from 'react';
import { Linking, Text, View, type TextStyle } from 'react-native';
import { Renderer, useMarkdown } from 'react-native-marked';
import { createThemedStyles } from '@/constants/themed-styles';
import { radii, spacing, typography } from '@/constants/theme';
import { useTheme } from '@/stores/theme';

const codeFont = process.env.EXPO_OS === 'ios' ? 'Menlo' : 'monospace';

function webLink(href: string) {
  try {
    const url = new URL(href);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

class ReportRenderer extends Renderer {
  constructor(private readonly bodyStyle: TextStyle) {
    super({ selectable: true });
  }

  override heading(children: string | ReactNode[], style?: TextStyle) {
    return <Text key={this.getKey()} selectable accessibilityRole="header" style={style}>{children}</Text>;
  }

  override link(children: string | ReactNode[], href: string, style?: TextStyle) {
    const url = webLink(href);
    if (!url) return this.text(children, this.bodyStyle);
    return <Text key={this.getKey()} selectable accessibilityRole="link" style={style}
      onPress={() => { void Linking.openURL(url).catch(() => {}); }}>{children}</Text>;
  }

  override image(_uri: string, alt?: string) {
    return alt ? this.text(alt, this.bodyStyle) : null;
  }

  override linkImage(_href: string, imageUrl: string, alt?: string) {
    return this.image(imageUrl, alt);
  }
}

export function ReportMarkdown({ text, announce = false }: { text: string; announce?: boolean }) {
  const { scheme } = useTheme();
  const styles = markdownStyles[scheme];
  const renderer = useMemo(() => new ReportRenderer(styles.text), [styles.text]);
  const content = useMarkdown(text, { colorScheme: scheme, styles, renderer });

  return <View style={{ paddingVertical: spacing.xs }} accessibilityLiveRegion={announce ? 'polite' : undefined}>
    {content}
  </View>;
}

const markdownStyles = createThemedStyles(colors => {
  const body = { ...typography.body, color: colors.text };
  const heading = { ...body, fontWeight: '700' as const, marginTop: spacing.sm, marginBottom: spacing.xs };
  return {
    text: body,
    paragraph: { paddingVertical: spacing.xs },
    h1: { ...heading, fontSize: 20, lineHeight: 28, paddingBottom: 0, borderBottomWidth: 0 },
    h2: { ...heading, fontSize: 18, lineHeight: 26, paddingBottom: 0, borderBottomWidth: 0 },
    h3: heading, h4: heading, h5: heading, h6: heading,
    strong: { ...body, fontWeight: '700' },
    em: { ...body, fontStyle: 'italic' },
    list: { paddingVertical: spacing.xs },
    li: body,
    link: { ...body, color: colors.accent, fontStyle: 'normal', textDecorationLine: 'underline' },
    blockquote: { borderLeftWidth: 2, borderLeftColor: colors.border, paddingLeft: spacing.md, opacity: 1 },
    hr: { borderBottomColor: colors.border },
    codespan: { ...body, fontFamily: codeFont, fontStyle: 'normal', fontWeight: '400', backgroundColor: colors.secondarySurface },
    code: { padding: spacing.md, borderRadius: radii.sm, backgroundColor: colors.secondarySurface },
    codeText: { ...body, fontFamily: codeFont },
    table: { borderColor: colors.border },
  };
});

