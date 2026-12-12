import {
  AppWindow, ArrowUpRight, Bot, Circle, CircleDot, Code2, Compass, Cpu, Flame, Gamepad2,
  Globe, Grid2X2, Laptop, Mail, MessagesSquare, Monitor, MonitorSmartphone, Orbit, Play,
  Rss, ScanLine, Search, Shield, Smartphone, Tablet, Terminal, Tv, Watch, type LucideIcon,
} from 'lucide-react-native';
import { Image, type ImageSource } from 'expo-image';
import { createElement, useId, useState, type ReactElement } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { faviconHostname } from '@/api/favicon';
import { SiteIcon } from '@/components/site-icon';
import { createThemedStyles } from '@/constants/themed-styles';
import { useTheme } from '@/stores/theme';

import { browserLogos } from '../../assets/icons/browser-logos/logos';
import { devicon } from '../../assets/icons/devicon/logos';

export type AnalyticsIconKind = 'browser' | 'device_type' | 'operating_system' | 'dimensions' | 'referrer';
type RasterArtwork = ImageSource | number;
type AnalyticsIconMatch = readonly [Icon: LucideIcon, logo?: string | RasterArtwork];
type AnalyticsIconRule = readonly [pattern: RegExp, match: AnalyticsIconMatch];
const iconSize = 17;
const rasterLogoStyle = { width: iconSize, height: iconSize, borderRadius: 3 };

// Match browser variants with their own artwork before the broader browser families.
const browserIcons: readonly AnalyticsIconRule[] = [
  [/\b(?:edge|edg|edga|edgios|edgw)\b/u, [Globe, browserLogos.edge]],
  [/\b(?:ie|msie|internet explorer|ie ?mobile)\b/u, [Orbit, browserLogos.internetExplorer]],
  [/\bsamsung ?(?:internet|browser)\b/u, [Orbit, browserLogos.samsungInternet]],
  [/\b(?:duck ?duck ?go|ddg)\b/u, [Search, browserLogos.duckDuckGo]],
  [/\b(?:gsa|google search(?: app)?)\b/u, [Search, devicon.google]],
  [/\b(?:hey ?tap(?: ?browser)?|oppo ?browser)\b/u, [AppWindow, require('../../assets/icons/browser-logos/asia/heytap-browser.png')]],
  [/\b(?:miui(?: ?browser)?|mi ?browser|xiaomi ?browser)\b/u, [AppWindow, require('../../assets/icons/browser-logos/asia/mi-browser.png')]],
  [/\bm?qq ?browser(?: ?(?:lite|mini))?\b/u, [AppWindow, require('../../assets/icons/browser-logos/asia/qq-browser.png')]],
  [/\bquark(?: ?(?:browser|pc))?\b/u, [AppWindow, require('../../assets/icons/browser-logos/asia/quark.png')]],
  [/\b(?:huawei ?browser|hbpc)\b/u, [AppWindow, require('../../assets/icons/browser-logos/asia/huawei-browser.png')]],
  [/\b(?:sogou ?(?:explorer|browser)|metasr)\b/u, [AppWindow, require('../../assets/icons/browser-logos/asia/sogou-browser.png')]],
  [/\bvivo ?browser\b/u, [AppWindow, require('../../assets/icons/browser-logos/asia/vivo-browser.png')]],
  [/^360(?: \d|$)|\b(?:360 ?(?:secure ?browser|browser|se)|qihoo ?browser)\b/u,
    [AppWindow, require('../../assets/icons/browser-logos/asia/360-secure-browser.png')]],
  [/\bbaidu ?mobile(?: ?browser)?\b/u, [AppWindow, require('../../assets/icons/browser-logos/asia/baidu-mobile-browser.png')]],
  [/\b(?:cốc ?cốc|coc ?coc)\b/u, [AppWindow, require('../../assets/icons/browser-logos/asia/coc-coc.png')]],
  [/\b(?:naver ?)?whale(?: ?browser)?\b/u, [AppWindow, require('../../assets/icons/browser-logos/asia/whale.png')]],
  [/\b(?:amazon ?)?silk(?: ?browser)?\b/u, [AppWindow, require('../../assets/icons/browser-logos/silk.png')]],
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

function referrerIcon(value: string): AnalyticsIconMatch {
  const source = value.trim().toLowerCase();
  if (!source || /^(?:\(?direct\)?|\(?none\)?|-)$/u.test(source)) return [ArrowUpRight];
  if (source.startsWith('mailto:')) return [Mail];
  const host = faviconHostname(value);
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

function RasterBrandLogo({ source, fallback }: { source: RasterArtwork; fallback: ReactElement }) {
  const [failed, setFailed] = useState(false);
  return failed ? fallback : <Image source={source} style={rasterLogoStyle} contentFit="contain"
    accessible={false} onError={() => setFailed(true)} />;
}

export function AnalyticsItemIcon({ kind, value }: { kind: AnalyticsIconKind; value: string }) {
  const { colors, scheme } = useTheme();
  const [Icon, logo] = getAnalyticsItemIcon(kind, value);
  const fallback = createElement(Icon, { size: iconSize, strokeWidth: 1.8, color: colors.accent, accessible: false });
  const artwork = typeof logo === 'string' ? <BrandLogo logo={logo} color={colors.text} fallback={fallback} />
    : logo === undefined ? fallback
      : <RasterBrandLogo key={typeof logo === 'number' ? logo : logo.uri} source={logo} fallback={fallback} />;
  return <View accessible={false} aria-hidden importantForAccessibility="no-hide-descendants" pointerEvents="none" style={themedStyles[scheme].badge}>
    {kind === 'referrer' ? <SiteIcon domain={value} size={iconSize} fallback={artwork} /> : artwork}
  </View>;
}

const themedStyles = createThemedStyles(colors => ({
  badge: { width: 28, height: 28, flexShrink: 0, borderRadius: 8, borderCurve: 'continuous',
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSurface },
}));
