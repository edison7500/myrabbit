import {
  AppWindow, ArrowUpRight, Bot, Circle, CircleDot, Code2, Compass, Cpu, Flame, Gamepad2,
  Globe, Grid2X2, Laptop, Mail, MessagesSquare, Monitor, MonitorSmartphone, Orbit, Play,
  Rss, ScanLine, Search, Shield, Smartphone, Tablet, Terminal, Tv, Watch, type LucideIcon,
} from 'lucide-react-native';
import { Image } from 'expo-image';
import { createElement, useEffect, useId, useState, type ReactElement } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { SiteIcon } from '@/components/site-icon';
import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';

import { browserLogos } from '../../assets/icons/browser-logos/logos';
import { devicon } from '../../assets/icons/devicon/logos';

export type AnalyticsIconKind = 'browser' | 'device_type' | 'operating_system' | 'dimensions' | 'referrer';
type AnalyticsIconMatch = readonly [Icon: LucideIcon, logo?: string];
type AnalyticsIconRule = readonly [pattern: RegExp, match: AnalyticsIconMatch];
const iconSize = 17;

// Match browser variants with their own artwork before the broader browser families.
const browserIcons: readonly AnalyticsIconRule[] = [
  [/\b(?:edge|edg|edga|edgios|edgw)\b/u, [Globe, browserLogos.edge]],
  [/\b(?:ie|msie|internet explorer|ie ?mobile)\b/u, [Orbit, browserLogos.internetExplorer]],
  [/\bsamsung ?(?:internet|browser)\b/u, [Orbit, browserLogos.samsungInternet]],
  [/\b(?:duck ?duck ?go|ddg)\b/u, [Search, browserLogos.duckDuckGo]],
  [/\b(?:gsa|google search(?: app)?)\b/u, [Search, devicon.google]],
  [/\bandroid (?:browser|(?:system )?web ?view)\b/u, [Bot, devicon.android]],
  [/\b(?:uc ?browser|uc ?web|uc mini)\b/u, [AppWindow, browserLogos.ucBrowser]],
  [/\bbrave\b/u, [Shield, browserLogos.brave]],
  [/\bvivaldi\b/u, [AppWindow, browserLogos.vivaldi]],
  [/\byandex(?:browser)?\b/u, [AppWindow, browserLogos.yandex]],
  [/^(?:mobile )?arc\b/u, [AppWindow, browserLogos.arc]],
  [/\b(?:wechat|micromessenger)\b/u, [MessagesSquare, browserLogos.weChat]],
  [/\btor\b/u, [Shield, browserLogos.tor]],
  [/\bopera ?gx\b/u, [Circle, browserLogos.operaGx]],
  [/\b(?:opera|opr)\b/u, [Circle, devicon.opera]],
  [/\b(?:firefox (?:focus|klar)|klar)\b/u, [Flame, browserLogos.firefoxFocus]],
  [/\b(?:chrome|crios)\b/u, [CircleDot, devicon.chrome]],
  [/\b(?:firefox|fxios)\b/u, [Flame, devicon.firefox]],
  [/\bsafari\b/u, [Compass, devicon.safari]],
  [/\bchromium\b/u, [CircleDot, browserLogos.chromium]],
  [/\bwebkit\b/u, [Compass, browserLogos.webkit]],
];

const operatingSystemIcons: readonly AnalyticsIconRule[] = [
  [/\bwindows\b/u, [Grid2X2, devicon.windows]],
  [/\b(?:mac ?os|os x|macintosh)\b/u, [Laptop, devicon.apple]],
  [/\b(?:ios|ipados|visionos)\b/u, [Smartphone, devicon.apple]],
  [/\bwatchos\b/u, [Watch, devicon.apple]],
  [/\btvos\b/u, [Tv, devicon.apple]],
  [/\bandroid\b/u, [Bot, devicon.android]],
  [/\b(?:chrome ?os|cr ?os)\b/u, [AppWindow, devicon.chrome]],
  [/\bchromium ?os\b/u, [AppWindow, browserLogos.chromium]],
  [/\bubuntu\b/u, [Terminal, devicon.ubuntu]],
  [/\bdebian\b/u, [Terminal, devicon.debian]],
  [/\bfedora\b/u, [Terminal, devicon.fedora]],
  [/\bcent ?os\b/u, [Terminal, devicon.centOs]],
  [/\b(?:red ?hat|rhel)\b/u, [Terminal, devicon.redHat]],
  [/\barch(?: ?linux)?\b/u, [Terminal, devicon.archLinux]],
  [/\bgentoo\b/u, [Terminal, devicon.gentoo]],
  [/\b(?:open ?suse|suse)\b/u, [Terminal, devicon.openSuse]],
  [/\b(?:raspbian|raspberry pi os)\b/u, [Terminal, devicon.raspberryPi]],
  [/\b(?:linux mint|mint)\b/u, [Terminal, devicon.linuxMint]],
  [/\bnix ?os\b/u, [Terminal, devicon.nixOs]],
  [/\brocky linux\b/u, [Terminal, devicon.rockyLinux]],
  [/\blinux\b/u, [Terminal, devicon.linux]],
];

const referrerDomains: readonly [Icon: LucideIcon, domains: readonly string[], logo?: string][] = [
  [Code2, ['github.com'], devicon.github],
  [MessagesSquare, ['facebook.com', 'fb.com'], devicon.facebook],
  [MessagesSquare, ['x.com', 'twitter.com', 't.co'], devicon.twitter],
  [MessagesSquare, ['linkedin.com'], devicon.linkedin],
  [Search, ['bing.com', 'duckduckgo.com', 'baidu.com', 'yandex.com', 'yandex.ru', 'ecosia.org',
    'search.brave.com', 'startpage.com', 'qwant.com', 'sogou.com', 'naver.com', 'seznam.cz', 'search.yahoo.com']],
  [Code2, ['gitlab.com', 'bitbucket.org', 'codeberg.org', 'sourceforge.net']],
  [Play, ['youtube.com', 'youtu.be', 'vimeo.com', 'twitch.tv', 'dailymotion.com', 'bilibili.com', 'tiktok.com']],
  [Mail, ['mail.google.com', 'outlook.com', 'outlook.live.com', 'outlook.office.com', 'mail.yahoo.com',
    'mail.proton.me', 'protonmail.com', 'mail.163.com', 'mail.qq.com']],
  [Search, ['google.com', 'google.co.uk', 'google.com.hk'], devicon.google],
  [Rss, ['feedly.com', 'inoreader.com', 'newsblur.com', 'feedbin.com', 'theoldreader.com']],
  [MessagesSquare, ['instagram.com', 'threads.net', 'threads.com', 'reddit.com', 'old.reddit.com', 'pinterest.com', 'news.ycombinator.com',
    'mastodon.social', 'bsky.app', 'weibo.com', 'zhihu.com', 'xiaohongshu.com', 't.me', 'telegram.org']],
];

function referrerHostname(value: string) {
  const source = value.trim();
  if (!source || /[\\\u0000-\u001f\u007f]/u.test(source)) return null;
  try {
    const url = new URL(source.startsWith('//') ? `https:${source}`
      : /^[a-z][a-z\d+.-]*:\/\//iu.test(source) ? source : `https://${source}`);
    if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password) return null;
    const host = url.hostname.replace(/\.$/u, '');
    // Referrers are traffic data. Request only DNS names that can identify public websites.
    if (host.length > 253 || !/^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+(?:[a-z]{2,63}|xn--[a-z\d-]{1,59})$/u.test(host)
      || /\.(?:localhost|local|internal|lan|onion|example|invalid|test|arpa)$/u.test(host)) return null;
    return host;
  } catch {
    return null;
  }
}

function referrerIcon(value: string): AnalyticsIconMatch {
  const source = value.trim().toLowerCase();
  if (!source || /^(?:\(?direct\)?|\(?none\)?|-)$/u.test(source)) return [ArrowUpRight];
  if (source.startsWith('mailto:')) return [Mail];
  const host = referrerHostname(value);
  if (host) {
    for (const [Icon, domains, logo] of referrerDomains) {
      if (domains.some(domain => host === domain || host.endsWith(`.${domain}`))) return [Icon, logo];
    }
    if (/(?:^|\.)(?:google|yahoo)\.(?:com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/u.test(host)) return [Search];
  }
  return [Globe];
}

export function getAnalyticsItemIcon(kind: AnalyticsIconKind, value: string): AnalyticsIconMatch {
  if (kind === 'referrer') return referrerIcon(value);
  if (kind === 'dimensions') return [ScanLine];
  const name = value.toLowerCase()
    .replace(/[._-]+/gu, ' ')
    .replace(/([a-z])(?=\d)/gu, '$1 ')
    .replace(/\s+/gu, ' ')
    .trim();
  if (kind === 'browser') {
    return browserIcons.find(([pattern]) => pattern.test(name))?.[1] ?? [AppWindow];
  }
  if (kind === 'device_type') {
    if (/\b(?:tablet|ipad)\b/u.test(name)) return [Tablet];
    if (/\b(?:mobile|phone|smartphone|iphone)\b/u.test(name)) return [Smartphone];
    if (/\b(?:desktop|computer|laptop)\b/u.test(name)) return [Monitor];
    if (/\b(?:console|playstation|xbox)\b/u.test(name)) return [Gamepad2];
    if (/\b(?:smarttv|smart tv|tv|television)\b/u.test(name)) return [Tv];
    if (/\b(?:wearable|watch|smartwatch)\b/u.test(name)) return [Watch];
    if (/\b(?:bot|crawler)\b/u.test(name)) return [Bot];
    return [MonitorSmartphone];
  }
  return operatingSystemIcons.find(([pattern]) => pattern.test(name))?.[1] ?? [Cpu];
}

function BrandLogo({ logo, color, fallback }: { logo: string; color: string; fallback: ReactElement }) {
  const prefix = `brand-${useId().replace(/[^a-zA-Z0-9_-]/gu, '')}-`;
  // Inline SVGs share a document on web, including when a browser has multiple ranked variants.
  const xml = logo
    .replace(/\bid="/gu, `id="${prefix}`)
    .replace(/url\(#/gu, `url(#${prefix}`)
    .replace(/href="#/gu, `href="#${prefix}`);
  return <SvgXml xml={xml} override={{ width: iconSize, height: iconSize, color, accessible: false }} fallback={fallback} />;
}

function ReferrerFavicon({ domain, serverUrl, fallback }: { domain: string; serverUrl?: string | null; fallback: ReactElement }) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading');

  useEffect(() => {
    if (status !== 'loading') return;
    const timeout = setTimeout(() => setStatus(current => current === 'loading' ? 'failed' : current), 10_000);
    return () => clearTimeout(timeout);
  }, [status]);

  if (status === 'failed') return serverUrl
    ? <SiteIcon serverUrl={serverUrl} domain={domain} size={iconSize} fallback={fallback} allowWebsiteFallback={false} />
    : fallback;

  return <>
    {status === 'loading' ? fallback : null}
    {/* A plain image source also works on web when the icon service doesn't allow CORS fetches. */}
    <Image source={{ uri: `https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico` }}
      style={{ position: 'absolute', width: iconSize, height: iconSize, borderRadius: 6, opacity: status === 'loaded' ? 1 : 0 }}
      contentFit="contain" cachePolicy="memory-disk" accessible={false}
      onLoad={() => setStatus(current => current === 'loading' ? 'loaded' : current)} onError={() => setStatus('failed')} />
  </>;
}

export function AnalyticsItemIcon({ kind, value, serverUrl }: { kind: AnalyticsIconKind; value: string; serverUrl?: string | null }) {
  const { colors, scheme } = useTheme();
  const [Icon, logo] = getAnalyticsItemIcon(kind, value);
  const fallback = createElement(Icon, { size: iconSize, strokeWidth: 1.8, color: colors.accent, accessible: false });
  const artwork = logo ? <BrandLogo logo={logo} color={colors.text} fallback={fallback} /> : fallback;
  const domain = kind === 'referrer' ? referrerHostname(value) : null;
  return <View accessible={false} aria-hidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={themedStyles[scheme].badge}>
    {domain ? <ReferrerFavicon key={domain} domain={domain} serverUrl={serverUrl} fallback={artwork} /> : artwork}
  </View>;
}

const themedStyles = createThemedStyles(colors => ({
  badge: { width: 28, height: 28, flexShrink: 0, borderRadius: 8, borderCurve: 'continuous',
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSurface },
}));
