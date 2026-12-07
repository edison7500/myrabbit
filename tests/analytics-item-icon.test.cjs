const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const createLoader = require('./load-source.cjs');
const { darkColors } = createLoader()('src/constants/theme.ts');
global.IS_REACT_ACT_ENVIRONMENT = true;

const iconNames = ['AppWindow', 'ArrowUpRight', 'Bot', 'Circle', 'CircleDot', 'Code2', 'Compass', 'Cpu', 'Flame', 'Gamepad2', 'Globe', 'Grid2X2', 'Laptop', 'Mail', 'MessagesSquare', 'Monitor', 'MonitorSmartphone', 'Orbit', 'Play', 'Rss', 'ScanLine', 'Search', 'Shield', 'Smartphone', 'Tablet', 'Terminal', 'Tv', 'Watch'];
const native = { View: 'View', Text: 'Text', Pressable: 'Pressable', StyleSheet: { create: value => value } };
native.FlatList = ({ data, renderItem, ...props }) => React.createElement('FlatList', props, data.map((item, index) => React.createElement(React.Fragment, { key: item.value }, renderItem({ item, index }))));
const load = createLoader({
  'react-native': native,
  'react-native-svg': { SvgXml: 'SvgXml' },
  'lucide-react-native': Object.fromEntries(iconNames.map(name => [name, name])),
  '@/stores/theme': { useTheme: () => ({ scheme: 'dark', colors: darkColors }) },
  '@/components/analytics-ui': { SectionHeading: 'SectionHeading' },
  '@/components/loading-skeleton': { LoadingSkeleton: 'LoadingSkeleton' },
});
const { getAnalyticsItemIcon, AnalyticsItemIcon } = load('src/components/analytics-item-icon.tsx');
const { browserLogos } = load('assets/icons/browser-logos/logos.ts');
const { devicon } = load('assets/icons/devicon/logos.ts');

test('technology icons normalize browser aliases and versioned names with stable fallbacks', () => {
  for (const [value, expected, logo] of [
    [' Chrome ', 'CircleDot', devicon.chrome], ['Mobile_Chrome', 'CircleDot', devicon.chrome],
    ['Chromium', 'CircleDot', browserLogos.chromium], ['CriOS', 'CircleDot', devicon.chrome],
    ['Mobile Safari', 'Compass', devicon.safari], ['Mobile Firefox', 'Flame', devicon.firefox], ['FxiOS', 'Flame', devicon.firefox],
    ['WebKit', 'Compass', browserLogos.webkit],
    ['Edge', 'Globe', browserLogos.edge], ['Edge Chromium', 'Globe', browserLogos.edge],
    ['EdgiOS', 'Globe', browserLogos.edge], ['Edge WebView2', 'Globe', browserLogos.edge],
    ['DuckDuckGo', 'Search', browserLogos.duckDuckGo], ['DuckDuckGo Privacy Browser', 'Search', browserLogos.duckDuckGo],
    ['GSA', 'Search', devicon.google], ['Google Search App', 'Search', devicon.google],
    ['Android Browser', 'Bot', devicon.android], ['Android System WebView', 'Bot', devicon.android],
    ['Chrome WebView', 'CircleDot', devicon.chrome],
    ['UCBrowser', 'AppWindow', browserLogos.ucBrowser], ['UC-Browser 15', 'AppWindow', browserLogos.ucBrowser],
    ['IE11', 'Orbit', browserLogos.internetExplorer], ['MSIE', 'Orbit', browserLogos.internetExplorer],
    ['Internet Explorer', 'Orbit', browserLogos.internetExplorer], ['IEMobile', 'Orbit', browserLogos.internetExplorer],
    ['Opera', 'Circle', devicon.opera], ['Opera GX', 'Circle', browserLogos.operaGx],
    ['Brave (Chromium)', 'Shield', browserLogos.brave], ['Samsung  Internet', 'Orbit', browserLogos.samsungInternet],
    ['Vivaldi', 'AppWindow', browserLogos.vivaldi], ['YandexBrowser', 'AppWindow', browserLogos.yandex],
    ['Arc Search', 'AppWindow', browserLogos.arc], ['WeChat (Mobile Safari)', 'MessagesSquare', browserLogos.weChat],
    ['Firefox Focus', 'Flame', browserLogos.firefoxFocus], ['Tor Browser (Firefox)', 'Shield', browserLogos.tor],
    ['', 'AppWindow'], ['Unknown browser', 'AppWindow'], ['Edgewood', 'AppWindow'], ['Arcade', 'AppWindow'],
  ]) {
    const [icon, brand] = getAnalyticsItemIcon('browser', value);
    assert.equal(icon, expected, value);
    assert.equal(brand, logo, value);
  }
  for (const [value, expected] of [
    ['DESKTOP', 'Monitor'], ['mobile', 'Smartphone'], ['iPad', 'Tablet'], ['smart-tv', 'Tv'], ['', 'MonitorSmartphone'],
  ]) assert.deepEqual(getAnalyticsItemIcon('device_type', value), [expected], value);
  for (const [value, expected, logo] of [
    ['Windows11', 'Grid2X2', devicon.windows], ['Mac OS X', 'Laptop', devicon.apple],
    ['iOS', 'Smartphone', devicon.apple], ['Android', 'Bot', devicon.android],
    ['Chrome_OS', 'AppWindow', devicon.chrome], ['Chromium OS', 'AppWindow', browserLogos.chromium],
    ['Ubuntu Touch', 'Terminal', devicon.ubuntu], ['Debian GNU/Linux', 'Terminal', devicon.debian],
    ['Fedora Linux', 'Terminal', devicon.fedora], ['CentOS', 'Terminal', devicon.centOs],
    ['RedHat', 'Terminal', devicon.redHat], ['Arch Linux', 'Terminal', devicon.archLinux],
    ['Gentoo', 'Terminal', devicon.gentoo], ['SUSE', 'Terminal', devicon.openSuse],
    ['Raspbian', 'Terminal', devicon.raspberryPi], ['Linux Mint', 'Terminal', devicon.linuxMint],
    ['NixOS', 'Terminal', devicon.nixOs], ['Rocky Linux', 'Terminal', devicon.rockyLinux],
    ['Linux', 'Terminal', devicon.linux], ['', 'Cpu'], ['Unknown OS', 'Cpu'],
  ]) {
    const [icon, brand] = getAnalyticsItemIcon('operating_system', value);
    assert.equal(icon, expected, value);
    assert.equal(brand, logo, value);
  }
  assert.deepEqual(getAnalyticsItemIcon('dimensions', '1920x1080'), ['ScanLine']);
});

test('referrer icons match real hosts and subdomains without matching lookalike domains', () => {
  for (const [value, expected, logo] of [
    ['https://www.google.com/search?q=analytics', 'Search', devicon.google], ['google.co.uk', 'Search', devicon.google], ['BING.COM', 'Search'],
    ['https://news.ycombinator.com/item?id=1', 'MessagesSquare'], ['docs.github.com', 'Code2', devicon.github], ['youtu.be/video', 'Play'],
    ['m.facebook.com', 'MessagesSquare', devicon.facebook], ['t.co', 'MessagesSquare', devicon.twitter], ['linkedin.com', 'MessagesSquare', devicon.linkedin],
    ['https://mail.google.com/mail/u/0', 'Mail'], ['mailto:team@example.test', 'Mail'], ['feedly.com', 'Rss'],
    ['', 'ArrowUpRight'], ['(direct)', 'ArrowUpRight'], ['-', 'ArrowUpRight'],
    ['fakegoogle.com', 'Globe'], ['google.com.example.test', 'Globe'], ['notgithub.com', 'Globe'],
    ['https://example.test/?next=https://google.com', 'Globe'], ['unknown.example', 'Globe'], ['not a URL', 'Globe'],
  ]) {
    const [icon, brand] = getAnalyticsItemIcon('referrer', value);
    assert.equal(icon, expected, value);
    assert.equal(brand, logo, value);
  }
});

test('referrer preview and full list render the same decorative icons and preserve row labels', async () => {
  const { ReferrersPreview } = load('src/features/referrers/referrers-preview.tsx');
  const { RankedList } = load('src/features/referrers/ranked-list.tsx');
  const items = [{ value: 'google.com', count: 12, percentage: 75 }, { value: 'unknown.example', count: 4, percentage: 25 }];
  let preview; let list;
  await act(async () => {
    preview = create(React.createElement(ReferrersPreview, { page: { items }, loading: false, error: '', onRetry() {}, onOpen() {} }));
    list = create(React.createElement(RankedList, { items, getLabel: item => item.value, header: null, empty: null, footer: null, refreshing: false, onRefresh() {}, onEndReached() {} }));
  });
  for (const tree of [preview, list]) {
    assert.equal(tree.root.findAllByType(AnalyticsItemIcon).length, 2);
    const logo = tree.root.findByType('SvgXml');
    assert.equal(logo.props.xml, devicon.google);
    assert.equal(logo.props.override.accessible, false);
    assert.equal(logo.props.fallback.type, 'Search');
    assert.equal(tree.root.findByType('Globe').props.accessible, false);
    assert.ok(tree.root.findByProps({ accessibilityLabel: 'google.com, 12 sessions' }));
    assert.ok(tree.root.findByProps({ accessibilityLabel: 'unknown.example, 4 sessions' }));
  }
  await act(async () => { preview.unmount(); list.unmount(); });
});

test('brand artwork keeps SVG references independent and monochrome marks legible in dark mode', async () => {
  let tree;
  await act(async () => {
    tree = create(React.createElement(React.Fragment, null,
      React.createElement(AnalyticsItemIcon, { kind: 'browser', value: 'Safari' }),
      React.createElement(AnalyticsItemIcon, { kind: 'browser', value: 'Mobile Safari' }),
      React.createElement(AnalyticsItemIcon, { kind: 'operating_system', value: 'iOS' }),
    ));
  });
  const [safari, mobileSafari, apple] = tree.root.findAllByType('SvgXml');
  const gradientId = logo => logo.props.xml.match(/\bid="([^"]+)"/u)[1];
  assert.notEqual(gradientId(safari), gradientId(mobileSafari));
  for (const browser of [safari, mobileSafari]) assert.ok(browser.props.xml.includes(`url(#${gradientId(browser)})`));
  assert.match(apple.props.xml, /fill="currentColor"/u);
  assert.equal(apple.props.override.color, darkColors.text);
  await act(async () => { tree.unmount(); });
});
