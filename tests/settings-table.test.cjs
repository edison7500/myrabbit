const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { act, create } = require('react-test-renderer');
const createLoader = require('./load-source.cjs');

global.IS_REACT_ACT_ENVIRONMENT = true;

function modifier(name) {
  return (...args) => ({ name, args });
}

function mount(t, variant, rows, fontScale = 1, stackValues = false) {
  const navigations = [];
  const ListItem = ({ children, trailing, ...props }) =>
    React.createElement('ListItem', { ...props, trailing }, children, trailing);
  const Pressable = ({ children, ...props }) =>
    React.createElement('Pressable', props, typeof children === 'function' ? children({ pressed: false }) : children);
  const load = createLoader({
    '@expo/ui': { Column: 'Column', Host: 'Host', ListItem, RNHostView: 'RNHostView', Text: 'NativeText' },
    '@expo/ui/jetpack-compose': { HorizontalDivider: 'HorizontalDivider' },
    '@expo/ui/jetpack-compose/modifiers': {
      fillMaxWidth: modifier('fillMaxWidth'), padding: modifier('padding'), selectable: modifier('selectable'), testID: modifier('testID'),
    },
    '@expo/ui/swift-ui': {
      Button: 'Button', Divider: 'Divider', HStack: 'HStack', RNHostView: 'RNHostView', Spacer: 'Spacer', Text: 'NativeText', VStack: 'VStack',
    },
    '@expo/ui/swift-ui/modifiers': {
      accessibilityAddTraits: modifier('traits'), accessibilityHidden: modifier('hidden'), accessibilityLabel: modifier('label'),
      accessibilityValue: modifier('value'), buttonStyle: modifier('buttonStyle'), contentShape: modifier('contentShape'),
      disabled: modifier('disabled'), font: modifier('font'), foregroundStyle: modifier('foregroundStyle'), frame: modifier('frame'),
      layoutPriority: modifier('layoutPriority'), lineLimit: modifier('lineLimit'), multilineTextAlignment: modifier('multilineTextAlignment'),
      padding: modifier('padding'), shapes: { rectangle: modifier('rectangle') },
    },
    'expo-router': { Link: 'Link', useRouter: () => ({ navigate: href => navigations.push(href) }) },
    'lucide-react-native': { Check: 'Check', ChevronRight: 'ChevronRight' },
    'react-native': {
      Pressable, Text: 'Text', View: 'View',
      StyleSheet: { create: styles => styles, hairlineWidth: 1 },
      useWindowDimensions: () => ({ width: 390, fontScale }),
    },
    '@/stores/theme': { useTheme: () => ({ scheme: 'dark', colors: { accent: '#aaa', muted: '#bbb', text: '#ccc', border: '#444', surface: '#222' } }) },
  });
  const { SettingsTable } = load(`src/components/settings-table${variant}.tsx`);
  let tree;
  act(() => { tree = create(React.createElement(SettingsTable, { rows, stackValues })); });
  t.after(() => act(() => tree.unmount()));
  return {
    root: tree.root,
    navigations,
    update(nextRows) { act(() => tree.update(React.createElement(SettingsTable, { rows: nextRows, stackValues }))); },
  };
}

test('iOS native rows navigate, express selection and retain an accessible long value', t => {
  const value = 'OpenRouter · a-long-model-name';
  const { root, navigations } = mount(t, '.ios', [
    { label: 'AI Reports', href: '/ai-settings', value, testID: 'ai-settings' },
    { label: 'Dark', selected: true, disabled: true, onPress() { assert.fail('must not select a disabled row'); } },
  ], 1.7);

  const [navigation, choice] = root.findAllByType('Button');
  navigation.props.onPress();
  assert.deepEqual(navigations, ['/ai-settings']);
  assert.equal(navigation.findAllByType('ChevronRight').length, 1);
  assert.deepEqual(navigation.findByType('RNHostView').findByType('View').props.style, { width: 16, height: 16 });
  assert.deepEqual(navigation.props.modifiers.find(item => item.name === 'value').args, [value]);
  assert.ok(navigation.findAllByType('NativeText').some(text => text.props.children === value));
  assert.equal(choice.props.onPress, undefined);
  assert.deepEqual(choice.props.modifiers.find(item => item.name === 'traits').args, [['isSelected']]);
  assert.equal(choice.findAllByType('Check').length, 1);
});

test('Android rows host Lucide in React Native and handle native radio selection once', t => {
  let selected = 0;
  const { root, navigations } = mount(t, '', [
    { label: 'Theme', href: '/appearance', value: 'Automatic', leading: 'Leading' },
    { label: 'Dark', selected: true, onPress() { selected++; } },
  ]);

  const [link, choice] = root.findAllByType('ListItem');
  link.props.onPress();
  assert.deepEqual(navigations, ['/appearance']);
  assert.equal(link.props.supportingText, 'Automatic');
  assert.equal(link.props.leading.type, 'RNHostView');
  assert.equal(link.props.trailing.type, 'RNHostView');
  assert.equal(choice.props.onPress, undefined);
  const selection = choice.props.modifiers.find(item => item.name === 'selectable');
  assert.equal(selection.args[0], true);
  assert.equal(selection.args[2], 'radioButton');
  selection.args[1]();
  assert.equal(selected, 1);
  assert.equal(choice.props.trailing.props.children.props.children.type, 'Check');
});

for (const [platform, variant] of [['iOS', '.ios'], ['Android', '']]) {
  test(`${platform} language rows keep their check hosts mounted when selection changes`, t => {
    const rows = (language, disabled = false) => [
      { label: 'English', testID: 'language-option-en', selected: language === 'en', disabled, onPress() {} },
      { label: '简体中文', testID: 'language-option-zh-Hans', selected: language === 'zh-Hans', disabled, onPress() {} },
    ];
    const { root, update } = mount(t, variant, rows('en'));
    const checkHosts = () => root.findAllByType('RNHostView').filter(host => host.findAllByType('Check').length > 0);
    const [english, chinese] = checkHosts();
    const opacities = () => checkHosts().map(host => {
      const { style } = host.findByType('View').props;
      return Object.assign({}, ...[style].flat()).opacity ?? 1;
    });
    assert.deepEqual(opacities(), [1, 0]);

    update(rows('en', true));
    assert.deepEqual(opacities(), [1, 0]);

    update(rows('zh-Hans'));
    assert.deepEqual(opacities(), [0, 1]);
    assert.equal(checkHosts()[0], english);
    assert.equal(checkHosts()[1], chinese);

    update(rows('en'));
    assert.deepEqual(opacities(), [1, 0]);
    assert.equal(checkHosts()[0], english);
    assert.equal(checkHosts()[1], chinese);
  });
}

test('web links wrap the entire row and theme buttons expose pressed state', t => {
  let selected = 0;
  const { root } = mount(t, '.web', [
    { label: 'Theme', href: '/appearance', value: 'Dark', testID: 'theme' },
    { label: 'Automatic', selected: false, onPress() { selected++; } },
    { label: 'Dark', selected: true, onPress() {} },
    { label: 'Light', href: '/disabled', disabled: true },
  ]);

  const link = root.findByType('Link');
  assert.equal(link.props.asChild, true);
  assert.equal(link.props.href, '/appearance');
  assert.equal(link.findByType('Pressable').props.accessibilityLabel, 'Theme, Dark');
  assert.equal(link.findAllByType('ChevronRight').length, 1);
  const [, automatic, dark, disabled] = root.findAllByType('Pressable');
  assert.equal(automatic.props.accessibilityRole, 'button');
  assert.equal(automatic.props['aria-pressed'], false);
  assert.equal(dark.props['aria-pressed'], true);
  assert.equal(disabled.props.focusable, false);
  automatic.props.onPress();
  assert.equal(selected, 1);
});

for (const [platform, variant, rowType, textType, columnType] of [
  ['iOS', '.ios', 'Button', 'NativeText', 'VStack'],
  ['web', '.web', 'Pressable', 'Text', 'View'],
]) {
  test(`${platform} can display a link value beneath its title at normal text size`, t => {
    const label = '25 Nov 2026 – 1 Dec 2026';
    const value = '2 Dec 2026 at 9:21 PM · local-model';
    const { root } = mount(t, variant, [{ label, value, href: '/overview/reports/1' }], 1, true);
    const row = root.findByType(rowType);
    const [title, subtitle] = row.findAllByType(textType);
    assert.deepEqual([title.props.children, subtitle.props.children], [label, value]);
    assert.equal(title.parent, subtitle.parent);
    assert.equal(title.parent.type, columnType);
    assert.equal(row.findAllByType('ChevronRight').length, 1);
  });
}
