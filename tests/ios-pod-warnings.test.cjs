const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const withIosPodWarnings = require('../plugins/with-ios-pod-warnings');

async function apply(contents) {
  const config = withIosPodWarnings({});
  const result = await config.mods.ios.podfile({ modResults: { contents } });
  return result.modResults.contents;
}

test('prebuild reuses the existing post_install hook and preserves its contents', async () => {
  const template = '  post_install do |installer|\n    react_native_post_install(installer)\n  end\n';
  const once = await apply(template);
  assert.equal(await apply(once), once);
  assert.equal(once.match(/post_install do/g).length, 1);
  assert.ok(once.endsWith('    react_native_post_install(installer)\n  end\n'));
  await assert.rejects(apply(''), /post_install/);
});

test('only downloaded and node_modules pods suppress compiler warnings', async (t) => {
  const hook = await apply('post_install do |installer|\nend\n');
  const result = spawnSync('ruby', ['-rpathname'], {
    cwd: path.resolve(__dirname, '..'),
    encoding: 'utf8',
    input: `
      def post_install
        sandbox = Object.new
        def sandbox.local?(name); name != 'SDWebImage'; end
        def sandbox.pod_dir(name); Pathname.new(name); end
        settings = {}
        pods = ['SDWebImage', 'node_modules/expo', 'modules/myrabbit-widgets/ios'].map do |name|
          settings[name] = {}
          target = Struct.new(:pod_name, :should_build?).new(name, true)
          config = Struct.new(:build_settings).new(settings[name])
          native = Struct.new(:build_configurations).new([config])
          [name, Struct.new(:target, :native_target).new(target, native)]
        end
        results = Struct.new(:pod_target_installation_results).new(pods.to_h)
        yield Struct.new(:sandbox, :target_installation_results).new(sandbox, results)
        expected = { 'GCC_WARN_INHIBIT_ALL_WARNINGS' => 'YES', 'SWIFT_SUPPRESS_WARNINGS' => 'YES' }
        abort settings.inspect unless settings.values == [expected, expected, {}]
      end
      ${hook}
    `,
  });
  if (result.error?.code === 'ENOENT') return t.skip('Ruby is unavailable');
  assert.equal(result.status, 0, result.stderr);
});
