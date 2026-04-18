const api = window.webpackUI;

const state = {
  projectDir: null,
  watching: false,
  analysis: null,
};

const els = {
  openProject: document.getElementById('open-project'),
  projectPath: document.getElementById('project-path'),
  mode: document.getElementById('mode'),
  run: document.getElementById('run'),
  watch: document.getElementById('watch'),
  stop: document.getElementById('stop'),
  log: document.getElementById('log-output'),
  empty: document.getElementById('ov-empty'),
  ovTotal: document.getElementById('ov-total'),
  ovTime: document.getElementById('ov-time'),
  ovAssets: document.getElementById('ov-assets'),
  ovWasted: document.getElementById('ov-wasted'),
  ovWarnings: document.getElementById('ov-warnings'),
  ovVersion: document.getElementById('ov-version'),
  assetList: document.getElementById('asset-list'),
  moduleList: document.getElementById('module-list'),
  tsSummary: document.getElementById('ts-summary'),
  tsRows: document.getElementById('ts-rows'),
  perfWarnings: document.getElementById('perf-warnings'),
  perfEntrypoints: document.getElementById('perf-entrypoints'),
  perfSlow: document.getElementById('perf-slow'),
};

function formatBytes(n) {
  if (n == null) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}

function formatMs(n) {
  if (n == null) return '—';
  if (n < 1000) return `${n} ms`;
  return `${(n / 1000).toFixed(2)} s`;
}

function appendLog({ level, message }) {
  const line = document.createElement('div');
  line.className = `line ${level || 'info'}`;
  const ts = new Date().toLocaleTimeString();
  line.textContent = `[${ts}] ${message}`;
  els.log.appendChild(line);
  els.log.scrollTop = els.log.scrollHeight;
}

function setupTabs() {
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(`tab-${tab.dataset.tab}`).classList.add('active');
    });
  });
}

function renderBars(container, items, getName, getSize, max, severity) {
  container.innerHTML = '';
  for (const item of items) {
    const size = getSize(item);
    const pct = max > 0 ? (size / max) * 100 : 0;
    const row = document.createElement('div');
    let cls = 'bar-row';
    if (severity) {
      const s = severity(item, size);
      if (s) cls += ` ${s}`;
    }
    row.className = cls;

    const fill = document.createElement('div');
    fill.className = 'bar-fill';
    fill.style.width = `${pct}%`;
    row.appendChild(fill);

    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = getName(item);
    name.title = getName(item);
    row.appendChild(name);

    const sizeEl = document.createElement('div');
    sizeEl.className = 'size';
    sizeEl.textContent = formatBytes(size);
    row.appendChild(sizeEl);

    container.appendChild(row);
  }
}

function renderOverview(a) {
  els.empty.style.display = 'none';
  els.ovTotal.textContent = formatBytes(a.bundle.totalSize);
  els.ovTime.textContent = formatMs(a.perf.durationMs);
  els.ovAssets.textContent = a.bundle.assets.length;
  els.ovWasted.textContent = a.treeShake.summary.wastedExports;
  els.ovWarnings.textContent = a.perf.warnings.length;
  els.ovVersion.textContent = a.perf.webpackVersion || '—';
}

function renderBundle(a) {
  const maxAsset = a.bundle.assets[0]?.size || 1;
  renderBars(
    els.assetList,
    a.bundle.assets,
    (x) => x.name,
    (x) => x.size,
    maxAsset,
    (item, size) => {
      if (size > 500 * 1024) return 'danger';
      if (size > 244 * 1024) return 'warn';
      return null;
    }
  );
  const top = a.bundle.modules.slice(0, 50);
  const maxModule = top[0]?.size || 1;
  renderBars(els.moduleList, top, (x) => x.name, (x) => x.size, maxModule);
}

function renderTreeShake(a) {
  const s = a.treeShake.summary;
  els.tsSummary.innerHTML = `
    <span class="pill"><strong>${s.modulesScanned}</strong>modules scanned</span>
    <span class="pill"><strong>${s.modulesWithUnused}</strong>with unused exports</span>
    <span class="pill"><strong>${s.wastedExports}</strong>wasted exports</span>
    <span class="pill"><strong>${s.bailoutCount}</strong>tree-shake bailouts</span>
  `;

  els.tsRows.innerHTML = '';
  for (const f of a.treeShake.findings) {
    const row = document.createElement('tr');
    const unusedTags = f.unusedExports.slice(0, 12)
      .map((u) => `<span class="tag">${escapeHtml(u)}</span>`).join('');
    const more = f.unusedExports.length > 12
      ? `<span class="tag">+${f.unusedExports.length - 12} more</span>` : '';
    const bailoutText = f.bailouts.slice(0, 3).map(escapeHtml).join('<br>') || '<span class="muted">—</span>';
    row.innerHTML = `
      <td class="mono">${escapeHtml(f.name)}</td>
      <td>${formatBytes(f.size)}</td>
      <td>${unusedTags}${more || '<span class="muted">—</span>'}</td>
      <td>${bailoutText}</td>
    `;
    els.tsRows.appendChild(row);
  }
  if (a.treeShake.findings.length === 0) {
    els.tsRows.innerHTML = `<tr><td colspan="4" class="muted">No tree-shaking issues detected. 🎉</td></tr>`;
  }
}

function renderPerf(a) {
  els.perfWarnings.innerHTML = '';
  if (a.perf.warnings.length === 0) {
    const li = document.createElement('li');
    li.textContent = 'No performance warnings.';
    li.style.borderLeftColor = 'var(--accent-2)';
    els.perfWarnings.appendChild(li);
  } else {
    for (const w of a.perf.warnings) {
      const li = document.createElement('li');
      if (w.severity === 'high') li.className = 'high';
      li.textContent = w.message;
      els.perfWarnings.appendChild(li);
    }
  }

  const epMax = Math.max(1, ...a.perf.entrypoints.map((e) => e.size));
  renderBars(
    els.perfEntrypoints,
    a.perf.entrypoints,
    (x) => x.name,
    (x) => x.size,
    epMax,
    (_item, size) => (size > 244 * 1024 ? 'warn' : null)
  );

  const slowMax = Math.max(1, ...a.perf.slowModules.map((m) => m.time));
  els.perfSlow.innerHTML = '';
  for (const m of a.perf.slowModules) {
    const pct = (m.time / slowMax) * 100;
    const row = document.createElement('div');
    row.className = 'bar-row';
    const fill = document.createElement('div');
    fill.className = 'bar-fill';
    fill.style.width = `${pct}%`;
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = m.name;
    name.title = m.name;
    const size = document.createElement('div');
    size.className = 'size';
    size.textContent = `${m.time.toFixed(1)} ms`;
    row.append(fill, name, size);
    els.perfSlow.appendChild(row);
  }
}

function renderAll(analysis) {
  state.analysis = analysis;
  renderOverview(analysis);
  renderBundle(analysis);
  renderTreeShake(analysis);
  renderPerf(analysis);
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function setProject(dir) {
  state.projectDir = dir;
  els.projectPath.textContent = dir || 'No project loaded';
  els.projectPath.classList.toggle('muted', !dir);
  els.run.disabled = !dir;
  els.watch.disabled = !dir;
}

async function init() {
  setupTabs();

  els.openProject.addEventListener('click', async () => {
    const dir = await api.openProject();
    if (!dir) return;
    const det = await api.detectConfig(dir);
    if (!det.configPath) {
      appendLog({ level: 'error', message: `No webpack config found in ${dir}` });
      return;
    }
    appendLog({ level: 'info', message: `Loaded ${det.configPath}` });
    setProject(dir);
  });

  els.run.addEventListener('click', async () => {
    if (!state.projectDir) return;
    els.run.disabled = true;
    const res = await api.runBuild({ projectDir: state.projectDir, mode: els.mode.value });
    els.run.disabled = false;
    if (res.ok) renderAll(res.analysis);
  });

  els.watch.addEventListener('click', async () => {
    if (!state.projectDir) return;
    const res = await api.startWatch({ projectDir: state.projectDir, mode: els.mode.value });
    if (res.ok) {
      state.watching = true;
      els.watch.disabled = true;
      els.run.disabled = true;
      els.stop.disabled = false;
    }
  });

  els.stop.addEventListener('click', async () => {
    await api.stopWatch();
    state.watching = false;
    els.watch.disabled = false;
    els.run.disabled = false;
    els.stop.disabled = true;
    appendLog({ level: 'info', message: 'Watch stopped.' });
  });

  api.onLog((p) => appendLog(p));
  api.onAnalysis((analysis) => renderAll(analysis));
}

init();
