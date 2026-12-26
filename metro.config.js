const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// ECharts and zrender import named helpers. tslib's "import" wrapper reads
// a missing CommonJS default under Metro. Select its direct ESM build instead.
config.resolver.resolveRequest = (context, name, platform) => {
  if (name === 'tslib' && /[/\\]node_modules[/\\](echarts|zrender)[/\\]/.test(context.originModulePath)) {
    return context.resolveRequest({ ...context, unstable_conditionNames: ['module'] }, name, platform);
  }
  return context.resolveRequest(context, name, platform);
};

module.exports = config;
