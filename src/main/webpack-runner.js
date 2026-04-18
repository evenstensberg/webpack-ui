const path = require('path');
const Module = require('module');

let activeWatcher = null;

function loadProjectWebpack(projectDir) {
  const localPath = path.join(projectDir, 'node_modules', 'webpack');
  try {
    const require_ = Module.createRequire(path.join(projectDir, 'package.json'));
    return require_(localPath);
  } catch {
    return require('webpack');
  }
}

function loadConfig(projectDir, mode) {
  const candidates = ['webpack.config.js', 'webpack.config.cjs', 'webpack.config.mjs'];
  let configPath = null;
  for (const name of candidates) {
    try {
      configPath = require.resolve(path.join(projectDir, name));
      break;
    } catch {}
  }
  if (!configPath) {
    throw new Error(`No webpack config found in ${projectDir}`);
  }
  // Bust the cache so re-runs pick up changes.
  delete require.cache[configPath];
  let config = require(configPath);
  if (typeof config === 'function') config = config({}, { mode });
  if (Array.isArray(config)) config = config[0];

  config.mode = mode;
  config.context = config.context || projectDir;
  config.stats = 'normal';
  // Force flags that surface tree-shaking & module data in stats.
  config.optimization = {
    ...(config.optimization || {}),
    usedExports: true,
    providedExports: true,
    sideEffects: true,
  };
  config.profile = true;
  return config;
}

function statsToJson(stats) {
  return stats.toJson({
    all: false,
    assets: true,
    chunks: true,
    chunkModules: true,
    modules: true,
    moduleAssets: true,
    nestedModules: true,
    reasons: true,
    usedExports: true,
    providedExports: true,
    optimizationBailout: true,
    errors: true,
    warnings: true,
    timings: true,
    builtAt: true,
    entrypoints: true,
    hash: true,
    version: true,
    performance: true,
  });
}

function runWebpack(projectDir, mode, onLog) {
  const webpack = loadProjectWebpack(projectDir);
  const config = loadConfig(projectDir, mode);
  onLog?.(`Loaded webpack ${webpack.version} from ${projectDir}`);
  const start = Date.now();

  return new Promise((resolve, reject) => {
    webpack(config, (err, stats) => {
      if (err) return reject(err);
      if (!stats) return reject(new Error('webpack returned no stats'));
      if (stats.hasErrors()) {
        const info = stats.toJson({ errors: true });
        info.errors?.forEach((e) => onLog?.(`error: ${e.message || e}`));
      }
      resolve({ stats: statsToJson(stats), durationMs: Date.now() - start });
    });
  });
}

function watchWebpack(projectDir, mode, { onLog, onStats, onError }) {
  stopWatch();
  const webpack = loadProjectWebpack(projectDir);
  const config = loadConfig(projectDir, mode);
  onLog?.(`Watch mode started (${mode})`);
  const compiler = webpack(config);
  const start = { t: Date.now() };
  activeWatcher = compiler.watch({ aggregateTimeout: 200 }, (err, stats) => {
    if (err) return onError?.(err);
    if (!stats) return;
    const duration = Date.now() - start.t;
    start.t = Date.now();
    onStats?.(statsToJson(stats), duration);
  });
}

function stopWatch() {
  if (activeWatcher) {
    try {
      activeWatcher.close(() => {});
    } catch {}
    activeWatcher = null;
  }
}

module.exports = { runWebpack, watchWebpack, stopWatch };
