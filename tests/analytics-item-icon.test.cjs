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
const mocks = {
  'react-native': native,
  'react-native-svg': { SvgXml: 'SvgXml' },
  '@expo/ui': { Host: 'Host', Picker: 'Picker' },
  'expo-image': { Image: 'Image' },
  'lucide-react-native': Object.fromEntries(iconNames.map(name => [name, name])),
  '@/stores/theme': { useTheme: () => ({ scheme: 'dark', colors: darkColors }) },
  '@/components/analytics-ui': { SectionHeading: 'SectionHeading' },
  '@/components/loading-skeleton': { LoadingSkeleton: 'LoadingSkeleton' },
};
const load = createLoader(mocks);
const { getAnalyticsItemIcon, AnalyticsItemIcon } = load('src/components/analytics-item-icon.tsx');
const { browserLogos } = load('assets/icons/browser-logos/logos.ts');
const { devicon } = load('assets/icons/devicon/logos.ts');
const browserAppIcon = name => load(`assets/icons/browser-logos/asia/${name}.png`);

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
    ['HeyTap', 'AppWindow', browserAppIcon('heytap-browser')], ['HeyTapBrowser 49', 'AppWindow', browserAppIcon('heytap-browser')],
    ['OPPO Browser (Chromium)', 'AppWindow', browserAppIcon('heytap-browser')],
    ['MIUI Browser', 'AppWindow', browserAppIcon('mi-browser')], ['MIUIBrowser', 'AppWindow', browserAppIcon('mi-browser')],
    ['Mi Browser 14.2', 'AppWindow', browserAppIcon('mi-browser')],
    ['QQBrowser', 'AppWindow', browserAppIcon('qq-browser')], ['QQBrowserLite', 'AppWindow', browserAppIcon('qq-browser')],
    ['MQQBrowser15', 'AppWindow', browserAppIcon('qq-browser')],
    ['Quark', 'AppWindow', browserAppIcon('quark')], ['QuarkPC (UC Browser)', 'AppWindow', browserAppIcon('quark')],
    ['Huawei Browser', 'AppWindow', browserAppIcon('huawei-browser')], ['HuaweiBrowser 14', 'AppWindow', browserAppIcon('huawei-browser')],
    ['Sogou Explorer', 'AppWindow', browserAppIcon('sogou-browser')], ['MetaSr 2', 'AppWindow', browserAppIcon('sogou-browser')],
    ['Vivo Browser', 'AppWindow', browserAppIcon('vivo-browser')], ['vivoBrowser', 'AppWindow', browserAppIcon('vivo-browser')],
    ['360', 'AppWindow', browserAppIcon('360-secure-browser')], ['QihooBrowser', 'AppWindow', browserAppIcon('360-secure-browser')],
    ['Baidu Mobile Browser', 'AppWindow', browserAppIcon('baidu-mobile-browser')],
    ['Coc Coc', 'AppWindow', browserAppIcon('coc-coc')], ['Cốc Cốc', 'AppWindow', browserAppIcon('coc-coc')],
    ['Whale', 'AppWindow', browserAppIcon('whale')], ['Naver Whale Browser', 'AppWindow', browserAppIcon('whale')],
    ['Silk', 'AppWindow', load('assets/icons/browser-logos/silk.png')], ['Amazon Silk 124', 'AppWindow', load('assets/icons/browser-logos/silk.png')],
    ['IE11', 'Orbit', browserLogos.internetExplorer], ['MSIE', 'Orbit', browserLogos.internetExplorer],
    ['Internet Explorer', 'Orbit', browserLogos.internetExplorer], ['IEMobile', 'Orbit', browserLogos.internetExplorer],
    ['Opera', 'Circle', devicon.opera], ['Opera GX', 'Circle', browserLogos.operaGx],
    ['Brave (Chromium)', 'Shield', browserLogos.brave], ['Samsung  Internet', 'Orbit', browserLogos.samsungInternet],
    ['Vivaldi', 'AppWindow', browserLogos.vivaldi], ['YandexBrowser', 'AppWindow', browserLogos.yandex],
    ['Arc Search', 'AppWindow', browserLogos.arc], ['WeChat (Mobile Safari)', 'MessagesSquare', browserLogos.weChat],
    ['Firefox Focus', 'Flame', browserLogos.firefoxFocus], ['Tor Browser (Firefox)', 'Shield', browserLogos.tor],
    ['', 'AppWindow'], ['Unknown browser', 'AppWindow'], ['Edgewood', 'AppWindow'], ['Arcade', 'AppWindow'],
    ['Quarkless Browser', 'AppWindow'], ['Tencent QQ', 'AppWindow'], ['Mint Browser', 'AppWindow'],
    ['Baidu', 'AppWindow'], ['Baidu Browser', 'AppWindow'], ['Sogou Mobile', 'AppWindow'], ['360 Speed Browser', 'AppWindow'],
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

test('bundled browser artwork renders as a decorative image with a local fallback', async t => {
  let tree;
  const render = value => React.createElement(AnalyticsItemIcon, { kind: 'browser', value });
  await act(async () => { tree = create(render('HeyTap')); });
  t.after(async () => { await act(async () => tree.unmount()); });
  const image = () => tree.root.findByType('Image').props;
  assert.equal(image().source, browserAppIcon('heytap-browser'));
  assert.equal(image().accessible, false);
  assert.equal(image().style.width, 17);
  await act(async () => image().onError());
  assert.equal(tree.root.findAllByType('Image').length, 0);
  assert.equal(tree.root.findByType('AppWindow').props.accessible, false);
  await act(async () => tree.update(render('Quark')));
  assert.equal(image().source, browserAppIcon('quark'));
});

test('bundled browser artwork also supports Expo Web asset descriptors', async t => {
  const source = { uri: '/assets/heytap-browser.png', width: 64, height: 64 };
  const { AnalyticsItemIcon: WebAnalyticsItemIcon } = createLoader({
    ...mocks,
    '../../assets/icons/browser-logos/asia/heytap-browser.png': source,
  })('src/components/analytics-item-icon.tsx');
  let tree;
  await act(async () => { tree = create(React.createElement(WebAnalyticsItemIcon, { kind: 'browser', value: 'HeyTap' })); });
  t.after(async () => { await act(async () => tree.unmount()); });
  assert.equal(tree.root.findByType('Image').props.source, source);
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

test('referrer preview and full list load host-only DuckDuckGo icons and keep existing labels and local fallbacks', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected favicon fetch.'); });
  const { ReferrersPreview } = load('src/features/referrers/referrers-preview.tsx');
  const { RankedList } = load('src/features/referrers/ranked-list.tsx');
  const doubao = 'HTTPS://DOUBAO.COM:8443/chat?source=analytics#reply';
  const google = 'www.google.com';
  const unavailable = 'unavailable.example.org';
  const items = [
    { value: doubao, count: 12, percentage: 60 },
    { value: google, count: 4, percentage: 20 },
    { value: unavailable, count: 3, percentage: 15 },
    { value: '(direct)', count: 1, percentage: 5 },
  ];
  const selections = [];
  const onSelect = value => selections.push(value);
  let preview; let list;
  await act(async () => {
    preview = create(React.createElement(ReferrersPreview, {
      page: { items }, loading: false, error: '', onRetry() {}, onOpen() {}, onSelect,
    }));
    list = create(React.createElement(RankedList, {
      items, getLabel: item => item.value, header: null, empty: null, footer: null,
      refreshing: false, onRefresh() {}, onEndReached() {}, onSelect,
    }));
  });
  t.after(async () => { await act(async () => { preview.unmount(); list.unmount(); }); });
  for (const tree of [preview, list]) {
    const doubaoRow = tree.root.findByProps({ accessibilityLabel: `${doubao}, 12 sessions` });
    const brandedRow = tree.root.findByProps({ accessibilityLabel: `${google}, 4 sessions` });
    const noImageRow = tree.root.findByProps({ accessibilityLabel: `${unavailable}, 3 sessions` });
    const directRow = tree.root.findByProps({ accessibilityLabel: '(direct), 1 sessions' });
    assert.equal(doubaoRow.findByType('Globe').props.accessible, false);
    const image = doubaoRow.findByType('Image');
    assert.equal(image.props.source.uri, 'https://icons.duckduckgo.com/ip3/doubao.com.ico');
    assert.equal(image.props.source.headers, undefined);
    assert.equal(image.props.accessible, false);
    await act(async () => image.props.onLoad());
    assert.equal(doubaoRow.findAllByType('Globe').length, 0);
    await act(async () => doubaoRow.props.onPress());

    assert.equal(brandedRow.findByType('SvgXml').props.xml, devicon.google);
    assert.equal(brandedRow.findByType('Image').props.source.uri, 'https://icons.duckduckgo.com/ip3/www.google.com.ico');
    await act(async () => brandedRow.findByType('Image').props.onError());
    assert.equal(brandedRow.findByType('SvgXml').props.xml, devicon.google);
    assert.equal(brandedRow.findAllByType('Image').length, 0);

    assert.equal(noImageRow.findByType('Image').props.source.uri, 'https://icons.duckduckgo.com/ip3/unavailable.example.org.ico');
    await act(async () => noImageRow.findByType('Image').props.onError());
    assert.equal(noImageRow.findAllByType('Image').length, 0);
    assert.equal(noImageRow.findByType('Globe').props.accessible, false);
    assert.equal(directRow.findAllByType('Image').length, 0);
    assert.equal(directRow.findByType('ArrowUpRight').props.accessible, false);
  }
  assert.deepEqual(selections, [doubao, doubao]);
  assert.equal(fetch.mock.callCount(), 0);
});

test('referrer icons skip non-website sources, ignore stale loads after host changes, and stop waiting after 10 seconds', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected favicon fetch.'); });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const render = (value, key) => React.createElement(AnalyticsItemIcon, { kind: 'referrer', value, key });
  const ignored = [
    '', '-', '(none)', 'mailto:contact@example.org', 'android-app://com.example.android',
    'not a URL', 'https://user@example.org', 'localhost:8080', 'demo.local', 'http://192.168.1.20', 'http://[::1]',
  ];
  let tree;
  await act(async () => {
    tree = create(React.createElement(React.Fragment, null, ignored.map(value => render(value, value))));
  });
  t.after(async () => { await act(async () => tree.unmount()); });
  assert.equal(tree.root.findAllByType('Image').length, 0);

  await act(async () => tree.update(render('example.org/old-path')));
  const previousImage = tree.root.findByType('Image').props;
  assert.equal(previousImage.source.uri, 'https://icons.duckduckgo.com/ip3/example.org.ico');
  await act(async () => tree.update(render('new.example.com')));
  await act(async () => previousImage.onLoad());
  const stalledImage = tree.root.findByType('Image').props;
  assert.equal(stalledImage.source.uri, 'https://icons.duckduckgo.com/ip3/new.example.com.ico');
  assert.equal(tree.root.findByType('Globe').props.accessible, false);

  await act(async () => t.mock.timers.tick(10_000));
  assert.equal(tree.root.findAllByType('Image').length, 0);
  await act(async () => stalledImage.onLoad());
  assert.equal(tree.root.findAllByType('Image').length, 0);
  assert.equal(tree.root.findByType('Globe').props.accessible, false);
  assert.equal(fetch.mock.callCount(), 0);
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
