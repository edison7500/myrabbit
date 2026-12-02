const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { act, create } = require('react-test-renderer');
const createLoader = require('./load-source.cjs');

global.IS_REACT_ACT_ENVIRONMENT = true;

function languageLoader(storage) {
  return createLoader({ '@react-native-async-storage/async-storage': { __esModule: true, default: storage } });
}

test('only recognized language choices restore from storage', async () => {
  for (const [saved, expected] of [[null, 'en'], ['zh', 'en'], ['en', 'en'], ['zh-Hans', 'zh-Hans']]) {
    const calls = [];
    const load = languageLoader({ getItem: async key => { calls.push(key); return saved; } });
    const { loadLanguage } = load('src/storage/language.ts');
    assert.equal(await loadLanguage(), expected);
    assert.deepEqual(calls, ['myrabbit.language.v1']);
  }
});

test('restores a language at startup and updates mounted consumers after saving', async t => {
  let saved = 'zh-Hans';
  let finishLoad;
  const pending = new Promise(resolve => { finishLoad = resolve; });
  let failSave = true;
  const load = languageLoader({
    getItem: () => pending,
    setItem: async (key, value) => {
      assert.equal(key, 'myrabbit.language.v1');
      if (failSave) throw new Error('Storage unavailable');
      saved = value;
    },
  });
  const { LanguageProvider } = load('src/stores/language-provider.tsx');
  const { useLanguage } = load('src/stores/language.ts');
  let state;
  function Probe() {
    state = useLanguage();
    return React.createElement('Text', null, state.text('Settings', '设置'));
  }
  let tree;
  await act(async () => { tree = create(React.createElement(LanguageProvider, null, React.createElement(Probe))); });
  t.after(() => act(() => tree.unmount()));
  assert.equal(state.ready, false);
  await act(async () => finishLoad(saved));
  assert.equal(state.ready, true);
  assert.equal(tree.toJSON().children[0], '设置');
  await assert.rejects(state.setLanguage('en'), /Storage unavailable/);
  assert.equal(state.language, 'zh-Hans');
  failSave = false;
  await act(() => state.setLanguage('en'));
  assert.equal(state.language, 'en');
  assert.equal(tree.toJSON().children[0], 'Settings');
  assert.equal(saved, 'en');
});

test('known errors are localized without changing English or unknown diagnostics', () => {
  const { localizeError } = createLoader()('src/localization/errors.ts');
  const forbidden = 'Your API key does not have permission to access this resource.';
  assert.equal(localizeError(forbidden, 'en'), forbidden);
  assert.equal(localizeError(forbidden, 'zh-Hans'), '此 API 密钥无权访问该资源。');
  assert.equal(localizeError('Unexpected breakdown sessions from Rybbit.', 'zh-Hans'), 'Rybbit 返回的数据格式异常。');
  assert.equal(localizeError('Connection diagnostic', 'zh-Hans'), 'Connection diagnostic');
});
