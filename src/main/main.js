const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const { runWebpack, watchWebpack, stopWatch } = require('./webpack-runner');
const { analyzeStats } = require('./analyzer');

let mainWindow = null;
const recentProjectsPath = path.join(app.getPath('userData'), 'recent-projects.json');

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#0f1115',
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  stopWatch();
  if (process.platform !== 'darwin') app.quit();
});

function loadRecent() {
  try {
    return JSON.parse(fs.readFileSync(recentProjectsPath, 'utf8'));
  } catch {
    return [];
  }
}

function saveRecent(list) {
  try {
    fs.writeFileSync(recentProjectsPath, JSON.stringify(list, null, 2));
  } catch (err) {
    console.error('Failed to save recent projects', err);
  }
}

function rememberProject(projectDir) {
  const list = loadRecent().filter((p) => p !== projectDir);
  list.unshift(projectDir);
  saveRecent(list.slice(0, 10));
}

ipcMain.handle('dialog:openProject', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select project root (must contain webpack.config.js)',
    properties: ['openDirectory'],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const dir = result.filePaths[0];
  rememberProject(dir);
  return dir;
});

ipcMain.handle('project:recent', () => loadRecent());

ipcMain.handle('project:detect', (_evt, projectDir) => {
  const candidates = ['webpack.config.js', 'webpack.config.cjs', 'webpack.config.mjs'];
  for (const name of candidates) {
    const full = path.join(projectDir, name);
    if (fs.existsSync(full)) return { configPath: full };
  }
  return { configPath: null };
});

ipcMain.handle('webpack:run', async (_evt, { projectDir, mode }) => {
  const send = (channel, payload) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
  };
  try {
    send('webpack:log', { level: 'info', message: `Starting ${mode} build in ${projectDir}` });
    const { stats, durationMs } = await runWebpack(projectDir, mode, (line) =>
      send('webpack:log', { level: 'info', message: line })
    );
    const analysis = analyzeStats(stats, { durationMs });
    send('webpack:log', { level: 'success', message: `Build completed in ${durationMs} ms` });
    return { ok: true, analysis };
  } catch (err) {
    send('webpack:log', { level: 'error', message: err.message });
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('webpack:watch:start', async (_evt, { projectDir, mode }) => {
  const send = (channel, payload) => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
  };
  try {
    watchWebpack(projectDir, mode, {
      onLog: (line) => send('webpack:log', { level: 'info', message: line }),
      onStats: (stats, durationMs) => {
        const analysis = analyzeStats(stats, { durationMs });
        send('webpack:analysis', analysis);
      },
      onError: (err) => send('webpack:log', { level: 'error', message: err.message }),
    });
    return { ok: true };
  } catch (err) {
    send('webpack:log', { level: 'error', message: err.message });
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('webpack:watch:stop', () => {
  stopWatch();
  return { ok: true };
});

ipcMain.handle('shell:openPath', (_evt, target) => shell.openPath(target));
