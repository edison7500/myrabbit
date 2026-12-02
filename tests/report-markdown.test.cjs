const assert = require('node:assert/strict');
const { test } = require('node:test');
const React = require('react');
const { act, create } = require('react-test-renderer');
const createLoader = require('./load-source.cjs');

global.IS_REACT_ACT_ENVIRONMENT = true;

const { darkColors } = createLoader()('src/constants/theme.ts');

async function renderReport(t, text) {
  const opened = [];
  const native = {
    ...Object.fromEntries(['Text', 'View', 'ScrollView', 'TouchableHighlight', 'Image', 'ImageBackground'].map(name => [name, name])),
    StyleSheet: { create: value => value, flatten: styles => Object.assign({}, ...styles) },
    Dimensions: { get: () => ({ width: 390, height: 844 }) },
    Linking: { openURL: async href => { opened.push(href); } },
  };
  const platformMocks = {
    'react-native': native,
    'react-native-svg': { SvgFromXml: 'SvgFromXml' },
    '@jsamr/react-native-li': { MarkedListItem: 'MarkedListItem', useMarkedList: () => ({}) },
    'react-native-reanimated-table': { TableWrapper: 'TableWrapper', Cell: 'Cell' },
  };
  const marked = createLoader(platformMocks)('node_modules/react-native-marked/src/index.ts');
  const { ReportMarkdown } = createLoader({
    ...platformMocks,
    'react-native-marked': marked,
    '@/stores/theme': { useTheme: () => ({ scheme: 'dark', colors: darkColors }) },
  })('src/features/overview/report-markdown.tsx');
  let tree;
  await act(async () => { tree = create(React.createElement(ReportMarkdown, { text, announce: true })); });
  t.after(() => act(async () => tree.unmount()));
  return { tree, opened, textNodes: () => tree.root.findAllByType('Text') };
}

test('report Markdown renders selectable themed headings, emphasis, and list items', async t => {
  const { textNodes, tree } = await renderReport(t, '### Evidence\n\n**Main finding**\nA finding with *emphasis*.\n\n- First\n- Second');
  const text = label => textNodes().find(node => node.props.children === label);
  assert.equal(text('Evidence').props.accessibilityRole, 'header');
  assert.equal(text('Main finding').props.style.fontWeight, '700');
  assert.equal(text('Main finding').props.style.color, darkColors.text);
  assert.equal(text('emphasis').props.style.fontStyle, 'italic');
  assert.equal(text('First').props.selectable, true);
  assert.equal(text('Second').props.selectable, true);
  assert.equal(tree.root.findAllByProps({ accessibilityLiveRegion: 'polite' }).length, 1);
  assert.doesNotMatch(JSON.stringify(tree.toJSON()), /\*\*Main finding|### Evidence|\*emphasis\*/);
});

test('report Markdown treats raw HTML and remote images as text and opens only web links on press', async t => {
  const { textNodes, opened, tree } = await renderReport(t, [
    '[Web link](https://example.test/guide)',
    '[App action](custom-app://fixture)',
    '[![Image description](https://example.test/report.svg)](https://example.test/)',
    '<b data-fixture="report">Inert HTML</b>',
  ].join('\n\n'));
  const nodes = textNodes();
  const links = nodes.filter(node => node.props.accessibilityRole === 'link');
  assert.equal(links.length, 1);
  assert.equal(links[0].props.children, 'Web link');
  assert.deepEqual(opened, []);
  await act(async () => links[0].props.onPress());
  assert.deepEqual(opened, ['https://example.test/guide']);
  assert.ok(nodes.some(node => node.props.children === 'App action' && !node.props.onPress));
  assert.ok(nodes.some(node => node.props.children === 'Image description'));
  assert.ok(nodes.some(node => typeof node.props.children === 'string' && node.props.children.startsWith('<b data-fixture=')));
  assert.equal(tree.root.findAllByType('Image').length, 0);
  assert.equal(tree.root.findAllByType('SvgFromXml').length, 0);
});
