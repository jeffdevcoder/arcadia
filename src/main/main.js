const { app, BrowserWindow, ipcMain, dialog, protocol, net, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

// ---------------------------------------------------------------------------
// Pasta de dados
// Modo portátil: se existir uma pasta "arcadia-data" ao lado do executável,
// tudo (biblioteca + capas) é salvo lá. Ótimo para levar num pendrive junto
// com os emuladores. Caso contrário, usa a pasta padrão do usuário.
// ---------------------------------------------------------------------------
function resolveDataDir() {
  const exeDir = process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(app.getPath('exe'));
  const portable = path.join(exeDir, 'arcadia-data');
  if (fs.existsSync(portable)) return portable;
  return app.getPath('userData');
}

let DATA_DIR, LIB_FILE, COVERS_DIR;

const DEFAULT_LIBRARY = {
  version: 1,
  settings: { theme: 'dark', sort: 'title', cardSize: 180, view: 'grid', tab: 'games' },
  emulators: [],
  games: []
};

function loadLibrary() {
  try {
    const raw = fs.readFileSync(LIB_FILE, 'utf8');
    const lib = JSON.parse(raw);
    return {
      ...DEFAULT_LIBRARY,
      ...lib,
      settings: { ...DEFAULT_LIBRARY.settings, ...(lib.settings || {}) }
    };
  } catch {
    return structuredClone(DEFAULT_LIBRARY);
  }
}

function saveLibrary(lib) {
  const tmp = LIB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(lib, null, 2), 'utf8');
  fs.renameSync(tmp, LIB_FILE);
}

// ---------------------------------------------------------------------------
// Argumentos: divide um template tipo `-L "cores/x.so" -fullscreen "{rom}"`
// respeitando aspas, e só DEPOIS substitui {rom}, para caminhos com espaço
// funcionarem sem precisar escapar nada.
// ---------------------------------------------------------------------------
function splitArgs(str) {
  const out = [];
  let cur = '';
  let quote = null;
  let has = false;
  for (const ch of str || '') {
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      has = true;
    } else if (/\s/.test(ch)) {
      if (has || cur) out.push(cur);
      cur = '';
      has = false;
    } else {
      cur += ch;
      has = true;
    }
  }
  if (has || cur) out.push(cur);
  return out;
}

function buildArgs(template, vars) {
  return splitArgs(template).map((a) =>
    a.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m))
  );
}

function launch(exe, args) {
  return new Promise((resolve) => {
    if (!exe) return resolve({ ok: false, error: 'Executável não definido.' });

    let cmd = exe;
    let cmdArgs = args;

    // macOS: bundles .app são abertos via `open`
    if (process.platform === 'darwin' && exe.endsWith('.app')) {
      cmd = 'open';
      cmdArgs = ['-a', exe, '--args', ...args];
    } else if (!fs.existsSync(exe)) {
      return resolve({ ok: false, error: `Arquivo não encontrado:\n${exe}` });
    }

    let child;
    try {
      child = spawn(cmd, cmdArgs, {
        cwd: exe.endsWith('.app') ? undefined : path.dirname(exe),
        detached: true,
        stdio: 'ignore',
        windowsHide: false
      });
    } catch (err) {
      return resolve({ ok: false, error: err.message });
    }

    let done = false;
    child.once('error', (err) => {
      if (done) return;
      done = true;
      const hint =
        err.code === 'EACCES'
          ? '\nSem permissão de execução (no Linux: chmod +x no arquivo).'
          : '';
      resolve({ ok: false, error: err.message + hint });
    });
    child.once('spawn', () => {
      if (done) return;
      done = true;
      child.unref();
      resolve({ ok: true });
    });
  });
}

// ---------------------------------------------------------------------------
// Atualizações: consulta a última release publicada no GitHub
// ---------------------------------------------------------------------------
const GITHUB_REPO = 'jeffdevcoder/arcadia';

function parseVersion(v) {
  return String(v || '')
    .replace(/^v/i, '')
    .split('-')[0]
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
}

function isNewer(latest, current) {
  const a = parseVersion(latest);
  const b = parseVersion(current);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x !== y) return x > y;
  }
  return false;
}

// Arquivos da release que servem para este sistema, na ordem de preferência
function assetsForPlatform(assets) {
  const pick = (test, label) =>
    assets.filter((a) => test(a.name.toLowerCase())).map((a) => ({ label, name: a.name, url: a.browser_download_url, size: a.size }));
  if (process.platform === 'win32') {
    return [
      ...pick((n) => n.endsWith('-windows-setup.exe'), 'Instalador (.exe)'),
      ...pick((n) => n.endsWith('-windows-portable.exe'), 'Portátil (.exe)')
    ];
  }
  if (process.platform === 'darwin') {
    const arch = process.arch === 'arm64' ? 'arm64' : 'x64';
    return pick((n) => n.endsWith(`-mac-${arch}.dmg`), `macOS ${arch === 'arm64' ? 'Apple Silicon' : 'Intel'} (.dmg)`);
  }
  return [
    ...pick((n) => n.endsWith('.deb'), 'Ubuntu/Debian (.deb)'),
    ...pick((n) => n.endsWith('.appimage'), 'AppImage')
  ];
}

async function checkUpdate() {
  const current = app.getVersion();
  try {
    const res = await net.fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Arcadia-Launcher' }
    });
    if (res.status === 404) return { ok: true, current, latest: current, hasUpdate: false };
    if (!res.ok) return { ok: false, current, error: `GitHub respondeu ${res.status}.` };
    const rel = await res.json();
    const latest = String(rel.tag_name || '').replace(/^v/i, '');
    return {
      ok: true,
      current,
      latest,
      hasUpdate: isNewer(latest, current),
      name: rel.name || `v${latest}`,
      notes: rel.body || '',
      page: rel.html_url,
      publishedAt: rel.published_at,
      assets: assetsForPlatform(rel.assets || [])
    };
  } catch (err) {
    return { ok: false, current, error: 'Sem conexão com o GitHub.' };
  }
}

// ---------------------------------------------------------------------------
// Janela
// ---------------------------------------------------------------------------
function createWindow() {
  // Ícone da janela/barra de tarefas (usado em dev e no Linux)
  const iconPath = path.join(__dirname, '..', 'renderer', 'assets', 'icon.png');
  const win = new BrowserWindow({
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    width: 1280,
    height: 800,
    minWidth: 720,
    minHeight: 480,
    backgroundColor: '#000000',
    title: 'Arcadia',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  // Links externos abrem no navegador
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // F11 = tela cheia
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      e.preventDefault();
    }
  });
}

protocol.registerSchemesAsPrivileged([
  { scheme: 'cover', privileges: { standard: true, secure: true, supportFetchAPI: true } }
]);

app.whenReady().then(() => {
  DATA_DIR = resolveDataDir();
  LIB_FILE = path.join(DATA_DIR, 'library.json');
  COVERS_DIR = path.join(DATA_DIR, 'covers');
  fs.mkdirSync(COVERS_DIR, { recursive: true });

  // cover://img/<arquivo> -> arquivo da pasta de capas
  protocol.handle('cover', (req) => {
    const name = path.basename(decodeURIComponent(new URL(req.url).pathname));
    return net.fetch(pathToFileURL(path.join(COVERS_DIR, name)).toString());
  });

  registerIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------
function registerIpc() {
  ipcMain.handle('library:load', () => loadLibrary());

  ipcMain.handle('library:save', (_e, lib) => {
    saveLibrary(lib);
    return true;
  });

  ipcMain.handle('info', () => ({
    platform: process.platform,
    version: app.getVersion(),
    dataDir: DATA_DIR
  }));

  ipcMain.handle('dialog:pickFile', async (e, opts = {}) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    const props = ['openFile'];
    if (process.platform === 'darwin') props.push('treatPackageAsDirectory');
    const res = await dialog.showOpenDialog(win, {
      title: opts.title || 'Selecionar arquivo',
      properties: opts.multi ? [...props, 'multiSelections'] : props,
      filters: opts.filters
    });
    if (res.canceled || !res.filePaths.length) return null;
    return opts.multi ? res.filePaths : res.filePaths[0];
  });

  // Copia a imagem escolhida para a pasta de capas e devolve o nome do arquivo
  ipcMain.handle('cover:import', (_e, srcPath) => {
    if (!srcPath || !fs.existsSync(srcPath)) return null;
    const ext = path.extname(srcPath).toLowerCase() || '.png';
    const name = crypto.randomBytes(8).toString('hex') + ext;
    fs.copyFileSync(srcPath, path.join(COVERS_DIR, name));
    return name;
  });

  ipcMain.handle('cover:delete', (_e, name) => {
    if (!name) return;
    const p = path.join(COVERS_DIR, path.basename(name));
    fs.rm(p, { force: true }, () => {});
  });

  ipcMain.handle('game:launch', async (_e, gameId) => {
    const lib = loadLibrary();
    const game = lib.games.find((g) => g.id === gameId);
    if (!game) return { ok: false, error: 'Jogo não encontrado.' };

    let result;
    if (game.type === 'native') {
      result = await launch(game.path, buildArgs(game.args || '', { rom: game.path }));
    } else {
      const emu = lib.emulators.find((x) => x.id === game.emulatorId);
      if (!emu) return { ok: false, error: 'Emulador deste jogo não foi configurado.' };
      if (!fs.existsSync(game.path)) {
        return { ok: false, error: `ROM não encontrada:\n${game.path}` };
      }
      const template = (game.args && game.args.trim()) || emu.args || '"{rom}"';
      result = await launch(emu.path, buildArgs(template, { rom: game.path }));
    }

    if (result.ok) {
      game.lastPlayed = Date.now();
      game.playCount = (game.playCount || 0) + 1;
      saveLibrary(lib);
    }
    return result;
  });

  // Abre o emulador sozinho (sem ROM), para configurar ou jogar pelo menu dele
  ipcMain.handle('emu:launch', async (_e, emuId) => {
    const lib = loadLibrary();
    const emu = lib.emulators.find((x) => x.id === emuId);
    if (!emu) return { ok: false, error: 'Emulador não encontrado.' };
    return launch(emu.path, []);
  });

  ipcMain.handle('update:check', () => checkUpdate());

  // Só abre links do GitHub (download da release / página da release)
  ipcMain.handle('update:open', (_e, url) => {
    if (typeof url === 'string' && url.startsWith('https://github.com/')) shell.openExternal(url);
  });

  ipcMain.handle('path:reveal', (_e, p) => {
    if (p) shell.showItemInFolder(p);
  });
}
