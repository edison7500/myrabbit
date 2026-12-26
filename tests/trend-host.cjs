// Run ECharts and the adapter's SVG painter. Substitute the native view and
// recognizers so tests can inspect the generated SVG and drive gesture events.
const React = require('react');
const path = require('node:path');
const adapter = path.dirname(require.resolve('@wuba/react-native-echarts/package.json'));
const { SVGRenderer } = require(path.join(adapter, 'lib/module/svg/SVGRenderer.js'));

function TrendSurface({ ref }) {
  const [svg, setSvg] = React.useState(null);
  React.useImperativeHandle(ref, () => ({
    getChartSize: () => ({}),
    elm: {
      setAttribute() {}, setAttributeNS() {}, removeAttribute() {},
      patch: (_, next) => setSvg(next),
    },
  }), []);
  return svg && React.createElement('Svg', { ...svg.attrs, nodes: svg.children });
}

function recognizer() {
  return {
    runOnJS() { return this; }, maxPointers() { return this; },
    activeOffsetX() { return this; }, failOffsetY() { return this; },
    enabled(value) { this.active = value; return this; },
    onFinalize(handler) { this.finalize = handler; return this; },
    onStart(handler) { this.start = handler; return this; },
    onUpdate(handler) { this.update = handler; return this; },
  };
}

const mocks = {
  './trend-surface': { TrendSurface, SVGRenderer },
  'react-native-gesture-handler': {
    GestureHandlerRootView: 'GestureHandlerRootView', GestureDetector: 'GestureDetector',
    Gesture: { Pinch: recognizer, Pan: recognizer, Race: (pinch, scrub) => ({ pinch, scrub }) },
  },
};

function chartPaths(tree) {
  function paths(nodes) {
    return nodes.flatMap(node => node.tag === 'g' ? paths(node.children) : node.tag === 'path' ? [node.attrs] : []);
  }
  return paths(tree.root.findByType('Svg').props.nodes).filter(attrs => attrs['stroke-dasharray'] !== '3,5');
}

function positions(d) {
  return [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => ({
    x: +Number(x).toFixed(2), y: +Number(y).toFixed(2),
  }));
}

module.exports = { mocks, chartPaths, positions };
