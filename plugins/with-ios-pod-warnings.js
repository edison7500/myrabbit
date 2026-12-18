const { withPodfile } = require('expo/config-plugins');
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode');

// Autolinked packages and our own modules are both development pods.
// Use the resolved source directory so local modules keep their diagnostics.
const configureWarnings = `    installer.target_installation_results.pod_target_installation_results.each_value do |result|
      next unless result.target.should_build?
      name = result.target.pod_name
      if installer.sandbox.local?(name)
        source = installer.sandbox.pod_dir(name).realpath
        next unless source.each_filename.include?('node_modules')
      end

      result.native_target.build_configurations.each do |config|
        config.build_settings['GCC_WARN_INHIBIT_ALL_WARNINGS'] = 'YES'
        config.build_settings['SWIFT_SUPPRESS_WARNINGS'] = 'YES'
      end
    end`;

module.exports = function withIosPodWarnings(config) {
  return withPodfile(config, (mod) => {
    mod.modResults.contents = mergeContents({
      src: mod.modResults.contents,
      newSrc: configureWarnings,
      tag: 'myrabbit-third-party-pod-warnings',
      anchor: /^\s*post_install do \|installer\|\s*$/,
      offset: 1,
      comment: '    #',
    }).contents;
    return mod;
  });
};
