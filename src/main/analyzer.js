// Analyze a webpack stats JSON and produce three reports:
//   1. bundle    – assets / chunks / module size breakdown
//   2. treeShake – modules with unused exports or sideEffect bailouts
//   3. perf      – timings + asset size budget warnings

const { analyzeDependencies } = require('./dependency-graph');

const KB = 1024;
const PERF_BUDGETS = {
  asset: 244 * KB,        // webpack's default asset-size warning
  entrypoint: 244 * KB,
};

function flattenModules(modules, out = []) {
  for (const m of modules || []) {
    out.push(m);
    if (m.modules) flattenModules(m.modules, out);
  }
  return out;
}

function analyzeBundle(stats) {
  const assets = (stats.assets || [])
    .map((a) => {
      const assetName = a.name || '(unnamed asset)';
      return {
      name: assetName,
      size: a.size,
      chunks: a.chunks,
      type: path.extname(assetName).slice(1) || 'other',
      info: a.info || {},
    };
    })
    .sort((a, b) => b.size - a.size);

  const totalSize = assets.reduce((sum, a) => sum + a.size, 0);

  const chunks = (stats.chunks || [])
    .map((c) => ({
      id: c.id,
      names: c.names,
      size: c.size,
      files: c.files,
      initial: c.initial,
      entry: c.entry,
      moduleCount: (c.modules || []).length,
    }))
    .sort((a, b) => b.size - a.size);

  const modules = flattenModules(stats.modules)
    .filter((m) => typeof m.size === 'number' && m.name)
    .map((m) => ({
      name: m.name,
      size: m.size,
      chunks: m.chunks || [],
    }))
    .sort((a, b) => b.size - a.size)
    .slice(0, 100);

  return { totalSize, assets, chunks, modules };
}

function analyzeTreeShaking(stats) {
  const all = flattenModules(stats.modules);
  const findings = [];

  for (const m of all) {
    if (!m.name) continue;
    const provided = Array.isArray(m.providedExports) ? m.providedExports : null;
    const used = m.usedExports;
    const bailouts = m.optimizationBailout || [];

    let unused = [];
    if (provided && Array.isArray(used)) {
      unused = provided.filter((name) => !used.includes(name));
    } else if (provided && used === false) {
      unused = provided;
    }

    if (unused.length === 0 && bailouts.length === 0) continue;

    findings.push({
      name: m.name,
      size: m.size || 0,
      providedExports: provided || [],
      usedExports: Array.isArray(used) ? used : used,
      unusedExports: unused,
      bailouts,
    });
  }

  findings.sort((a, b) => {
    const aWaste = a.unusedExports.length * (a.size || 1);
    const bWaste = b.unusedExports.length * (b.size || 1);
    return bWaste - aWaste;
  });

  const wastedExports = findings.reduce((n, f) => n + f.unusedExports.length, 0);
  const bailoutCount = findings.reduce((n, f) => n + f.bailouts.length, 0);

  return {
    findings: findings.slice(0, 200),
    summary: {
      modulesScanned: all.length,
      modulesWithUnused: findings.filter((f) => f.unusedExports.length > 0).length,
      wastedExports,
      bailoutCount,
    },
  };
}

function analyzePerformance(stats, { durationMs }) {
  const warnings = [];
  for (const a of stats.assets || []) {
    if (a.size > PERF_BUDGETS.asset) {
      warnings.push({
        type: 'asset-too-large',
        message: `${a.name} (${formatBytes(a.size)}) exceeds the ${formatBytes(PERF_BUDGETS.asset)} asset budget`,
        severity: a.size > PERF_BUDGETS.asset * 2 ? 'high' : 'medium',
      });
    }
  }

  const entrypoints = Object.entries(stats.entrypoints || {}).map(([name, ep]) => {
    const size = (ep.assets || []).reduce((s, a) => s + (a.size || 0), 0);
    if (size > PERF_BUDGETS.entrypoint) {
      warnings.push({
        type: 'entrypoint-too-large',
        message: `Entrypoint "${name}" (${formatBytes(size)}) exceeds the ${formatBytes(PERF_BUDGETS.entrypoint)} budget`,
        severity: 'high',
      });
    }
    return { name, size, assetCount: (ep.assets || []).length };
  });

  // Slowest modules from profile data.
  const all = flattenModules(stats.modules);
  const slow = all
    .filter((m) => m.profile && m.name)
    .map((m) => ({
      name: m.name,
      time:
        (m.profile.factory || 0) +
        (m.profile.building || 0) +
        (m.profile.integration || 0),
    }))
    .sort((a, b) => b.time - a.time)
    .slice(0, 15);

  return {
    durationMs,
    builtAt: stats.builtAt,
    hash: stats.hash,
    webpackVersion: stats.version,
    warnings,
    entrypoints,
    slowModules: slow,
    nativeWarnings: stats.warnings || [],
    nativeErrors: stats.errors || [],
  };
}

function formatBytes(n) {
  if (n < KB) return `${n} B`;
  if (n < KB * KB) return `${(n / KB).toFixed(1)} KB`;
  return `${(n / KB / KB).toFixed(2)} MB`;
}

const path = require('path');

function analyzeStats(stats, ctx = {}) {
  return {
    bundle: analyzeBundle(stats),
    treeShake: analyzeTreeShaking(stats),
    perf: analyzePerformance(stats, { durationMs: ctx.durationMs || 0 }),
    dependencies: analyzeDependencies(stats),
    meta: {
      generatedAt: Date.now(),
    },
  };
}

module.exports = { analyzeStats, formatBytes };
