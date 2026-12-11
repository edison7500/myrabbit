const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const createLoader = require('./load-source.cjs');
global.IS_REACT_ACT_ENVIRONMENT = true;

const { duckDuckGoFaviconUrl, getDuckDuckGoFavicon } = createLoader()('src/api/favicon.ts');

test('website icon URLs send just the public hostname to DuckDuckGo', () => {
  for (const value of ['www.17ce.com', ' https://WWW.17ce.com.:8443/path?source=1#anchor ', '//www.17ce.com/path']) {
    assert.equal(duckDuckGoFaviconUrl(value), 'https://icons.duckduckgo.com/ip3/www.17ce.com.ico');
  }
  assert.equal(duckDuckGoFaviconUrl('例子.com'), 'https://icons.duckduckgo.com/ip3/xn--fsqu00a.com.ico');
  for (const value of ['(direct)', 'local.test', '127.0.0.1', 'myhost.local', 'https://user@www.17ce.com/', 'file://www.17ce.com']) {
    assert.equal(duckDuckGoFaviconUrl(value), null, value);
  }
});

test('widget favicon requests DuckDuckGo without credentials and preserves binary data', async t => {
  let bytes;
  const fetchMock = t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(url, 'https://icons.duckduckgo.com/ip3/www.17ce.com.ico');
    assert.equal(options.credentials, 'omit');
    assert.deepEqual(options.headers, { Accept: 'image/*' });
    return new Response(Uint8Array.from(bytes), { headers: { 'content-type': 'image/x-icon' } });
  });
  t.mock.method(global, 'btoa', () => { throw new Error('btoa cannot be required by the widget'); });
  for (bytes of [[255], [255, 16], [255, 16, 128], [255, 16, 128, 42]]) {
    const icon = await getDuckDuckGoFavicon('https://www.17ce.com/path', new AbortController().signal);
    assert.equal(icon, Buffer.from(bytes).toString('base64'));
  }
  await assert.rejects(getDuckDuckGoFavicon('local.test', new AbortController().signal));
  assert.equal(fetchMock.mock.callCount(), 4);
});

test('widget favicon rejects a missing icon, non-image response and empty body', async t => {
  let response;
  t.mock.method(global, 'fetch', async () => response);
  for (const candidate of [
    new Response('placeholder', { status: 404, headers: { 'content-type': 'image/png' } }),
    new Response('<html>', { headers: { 'content-type': 'text/html' } }),
    new Response(null, { headers: { 'content-type': 'image/png' } }),
  ]) {
    response = candidate;
    await assert.rejects(getDuckDuckGoFavicon('www.17ce.com', new AbortController().signal));
  }
});

test('site icon displays the DuckDuckGo image and falls back on error or timeout', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { SiteIcon } = createLoader({
    'expo-image': { Image: 'Image' },
    'lucide-react-native': { Globe: 'Globe' },
    'react-native': { View: 'View' },
  })('src/components/site-icon.tsx');
  let tree;
  const render = domain => React.createElement(SiteIcon, { domain, size: 17 });
  await act(async () => { tree = create(render('www.17ce.com')); });
  t.after(async () => { await act(async () => tree.unmount()); });
  const image = () => tree.root.findByType('Image').props;
  const hasGlobe = () => tree.root.findAllByType('Globe').length === 1;
  const first = image();
  assert.deepEqual(first.source, { uri: 'https://icons.duckduckgo.com/ip3/www.17ce.com.ico' });
  assert.equal(first.accessible, false);
  assert.equal(hasGlobe(), true);
  await act(async () => first.onLoad());
  assert.equal(hasGlobe(), false);

  await act(async () => tree.update(render('doubao.com')));
  const second = image();
  assert.deepEqual(second.source, { uri: 'https://icons.duckduckgo.com/ip3/doubao.com.ico' });
  assert.equal(hasGlobe(), true);
  await act(async () => first.onError());
  assert.equal(image().source.uri, second.source.uri);
  await act(async () => second.onError());
  assert.equal(tree.root.findAllByType('Image').length, 0);
  assert.equal(hasGlobe(), true);

  await act(async () => tree.update(render('google.com')));
  const slow = image();
  await act(async () => t.mock.timers.tick(10_000));
  assert.equal(tree.root.findAllByType('Image').length, 0);
  await act(async () => slow.onLoad());
  assert.equal(hasGlobe(), true);
  await act(async () => tree.update(render('localhost')));
  assert.equal(tree.root.findAllByType('Image').length, 0);
  assert.equal(hasGlobe(), true);
});

test('analytics site switcher uses the selected hostname independently of the displayed site label', async () => {
  const { SiteSwitcher } = createLoader({
    'expo-router': { Link: 'Link' },
    'lucide-react-native': { ChevronDown: 'ChevronDown' },
    'react-native': { Pressable: 'Pressable', Text: 'Text', StyleSheet: { create: value => value } },
    '@/stores/session': { useSession: () => ({ site: { domain: 'www.17ce.com' } }) },
    './analytics-filter-bar': {},
    './date-range-selector': {},
    './site-icon': { SiteIcon: 'SiteIcon' },
  })('src/components/analytics-controls.tsx');
  let tree;
  await act(async () => { tree = create(React.createElement(SiteSwitcher, { siteLabel: 'My Site · www.17ce.com' })); });
  assert.deepEqual(tree.root.findByType('SiteIcon').props, { domain: 'www.17ce.com', size: 17 });
  assert.equal(tree.root.findByType('Link').props.href, '/sites');
  await act(async () => tree.unmount());
});
