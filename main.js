const { app, BrowserWindow, Menu, ipcMain, dialog, shell, session, safeStorage, net } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

let win;
// For testing a build next to the real one: LILY_USERDATA=/some/folder keeps its data separate.
if (process.env.LILY_USERDATA) app.setPath('userData', process.env.LILY_USERDATA);

function chromeUA(ua) {
  return ua.replace(/\s?Electron\/\S+/, '').replace(/\s?lily-path\/\S+/i, '').replace(/\s?Lily Path\/\S+/i, '');
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600,
    backgroundColor: '#f5f4ef',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 14 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      webviewTag: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  loadShell();
  // Coming back to Lily Path: look for a newer version (at most every 10 minutes).
  win.on('focus', () => { if (Date.now() - lastCheck > 10 * 60 * 1000) checkShell(true); });
}

/* Auto-update. The shell (index.html, app.js, style.css) is downloaded from GitHub Pages, the same place the
   apps load from, so a merge shows up without rebuilding the Mac app. It keeps a copy in this app's data
   folder for days with no internet, and falls back to the copy built into the app. Pictures, sounds and the
   offline apps still come from the built-in copy. A page made for a newer main.js (lily-main above MAIN_API)
   is never used: that change needs a rebuild. */
const PAGES = process.env.LILY_PAGES || 'https://mcdanieljordan.github.io/Lily-Path-Suite/';   // LILY_PAGES: for testing only
const MAIN_API = 1;
const SHELL_FILES = ['index.html', 'app.js', 'style.css'];
let lastCheck = 0, shellSig = '';
const shellDir = () => path.join(app.getPath('userData'), 'shell');
async function getText(url) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await (net && net.fetch ? net.fetch : fetch)(url + '?t=' + Date.now(), { signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.text();
  } finally { clearTimeout(t); }
}
async function fetchShell() {
  const got = await Promise.all(SHELL_FILES.map(f => getText(PAGES + f)));
  const m = /<meta name="lily-main" content="(\d+)"/.exec(got[0]);
  if (!m || +m[1] > MAIN_API || !/<header class="bar"/.test(got[0]) || got[1].length < 20000 || got[2].length < 2000) throw new Error('shell check failed');
  return got;
}
function writeShell(got) {
  const dir = shellDir(); fs.mkdirSync(dir, { recursive: true });
  const base = 'file://' + __dirname.split(path.sep).map(encodeURIComponent).join('/') + '/';
  const own = f => 'file://' + path.join(dir, f).split(path.sep).map(encodeURIComponent).join('/');
  const html = got[0]
    .replace(/href="style\.css[^"]*"/, 'href="' + own('style.css') + '"')
    .replace(/src="app\.js[^"]*"/, 'src="' + own('app.js') + '"')
    .replace('<head>', '<head>\n<base href="' + base + '">');
  fs.writeFileSync(path.join(dir, 'app.js'), got[1]);
  fs.writeFileSync(path.join(dir, 'style.css'), got[2]);
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  fs.writeFileSync(path.join(dir, 'sig.txt'), sigOf(got));
}
const sigOf = got => require('crypto').createHash('sha1').update(got.join('\u0000')).digest('hex');
async function loadShell() {
  const dir = shellDir();
  try { const got = await fetchShell(); writeShell(got); shellSig = sigOf(got); } catch (e) {}
  lastCheck = Date.now();
  try { if (!shellSig) shellSig = fs.readFileSync(path.join(dir, 'sig.txt'), 'utf8'); } catch (e) {}
  if (shellSig && fs.existsSync(path.join(dir, 'index.html'))) {
    try { await win.loadFile(path.join(dir, 'index.html')); return; } catch (e) {}
  }
  shellSig = ''; win.loadFile('index.html');
}
async function checkShell(tell) {
  lastCheck = Date.now();
  try {
    const got = await fetchShell(), sig = sigOf(got);
    if (sig === shellSig) return;
    writeShell(got); shellSig = sig;
    if (tell && win) win.webContents.send('shell-update');
  } catch (e) {}
}

app.whenReady().then(() => {
  const ses = session.fromPartition('persist:lily');
  ses.setUserAgent(chromeUA(ses.getUserAgent()));
  ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(true));
  // Apps from GitHub Pages: always ask for the newest copy (a quick 'not changed' when nothing is new), so a merge shows up
  // on the next load with no cache clearing.
  const fresh = (d, cb) => { const h = d.requestHeaders; if (/^https:\/\/mcdanieljordan\.github\.io\//.test(d.url)) { h['Cache-Control'] = 'no-cache'; h['Pragma'] = 'no-cache'; } cb({ requestHeaders: h }); };
  ses.webRequest.onBeforeSendHeaders(fresh);
  session.defaultSession.webRequest.onBeforeSendHeaders(fresh);
  app.userAgentFallback = chromeUA(app.userAgentFallback);

  // "Send to Battleship": catch the groups CSV that Leader Locator exports and hand it to the app instead of saving it.
  let expectUntil = 0;
  ipcMain.on('expect-groups', () => { expectUntil = Date.now() + 20000; });
  ses.on('will-download', (_e, item) => {
    const name = item.getFilename();
    if (Date.now() < expectUntil && /_groups_.*\.csv$/i.test(name)) {
      expectUntil = 0;
      const tmp = path.join(os.tmpdir(), 'lily-' + Date.now() + '-' + name.replace(/[^\w.-]/g, '_'));
      item.setSavePath(tmp);
      item.once('done', (_ev, state) => {
        if (state === 'completed') { try { const text = fs.readFileSync(tmp, 'utf8'); if (win) win.webContents.send('groups-csv', { text, name }); } catch (err) {} }
        try { fs.unlinkSync(tmp); } catch (err) {}
      });
    }
  });

  // Saved logins: encrypted with the macOS Keychain (safeStorage), kept only in this app's own data folder.
  const credFile = () => path.join(app.getPath('userData'), 'logins.json');
  const loadCreds = () => { try { return JSON.parse(fs.readFileSync(credFile(), 'utf8')); } catch (e) { return { sites: {}, never: [] }; } };
  const saveCreds = d => fs.writeFileSync(credFile(), JSON.stringify(d), { mode: 0o600 });
  const hostFor = e => { try { return new URL(e.senderFrame ? e.senderFrame.url : e.sender.getURL()).hostname.replace(/^www\./, ''); } catch (x) { return ''; } };
  const fromWebview = e => e.sender && e.sender.getType && e.sender.getType() === 'webview';
  const pending = new Map();
  ipcMain.on('cred-preload-path', e => { e.returnValue = 'file://' + path.join(__dirname, 'cred-preload.js'); });
  ipcMain.handle('cred:list', e => { if (!fromWebview(e) || !safeStorage.isEncryptionAvailable()) return []; const h = hostFor(e); return Object.keys(loadCreds().sites[h] || {}); });
  ipcMain.handle('cred:get', (e, user) => {
    if (!fromWebview(e) || !safeStorage.isEncryptionAvailable()) return null;
    const v = (loadCreds().sites[hostFor(e)] || {})[user]; if (!v) return null;
    try { return safeStorage.decryptString(Buffer.from(v, 'base64')); } catch (x) { return null; }
  });
  ipcMain.handle('cred:delete', (e, user) => { if (!fromWebview(e)) return; const d = loadCreds(), h = hostFor(e); if (d.sites[h]) { delete d.sites[h][user]; if (!Object.keys(d.sites[h]).length) delete d.sites[h]; saveCreds(d); } });
  ipcMain.on('cred:pending', (e, p) => {
    if (!fromWebview(e) || !safeStorage.isEncryptionAvailable() || !p || !p.user || !p.pass) return;
    const h = hostFor(e), d = loadCreds();
    if ((d.never || []).includes(h)) return;
    if (d.sites[h] && d.sites[h][p.user]) { try { if (safeStorage.decryptString(Buffer.from(d.sites[h][p.user], 'base64')) === p.pass) return; } catch (x) {} }
    pending.set(e.sender.id, { host: h, user: String(p.user).slice(0, 200), pass: String(p.pass).slice(0, 500), at: Date.now() });
  });
  ipcMain.on('cred:save-pending', e => {
    const p = pending.get(e.sender.id); if (!p || !fromWebview(e)) return; pending.delete(e.sender.id);
    const d = loadCreds(); d.sites[p.host] = d.sites[p.host] || {}; d.sites[p.host][p.user] = safeStorage.encryptString(p.pass).toString('base64'); saveCreds(d);
  });
  ipcMain.on('cred:drop-pending', e => { pending.delete(e.sender.id); });
  ipcMain.on('cred:never', e => { const p = pending.get(e.sender.id); pending.delete(e.sender.id); if (!p) return; const d = loadCreds(); d.never = Array.from(new Set((d.never || []).concat(p.host))); saveCreds(d); });

  // Links that try to open a new window become a new tab instead.
  app.on('web-contents-created', (_e, wc) => {
    if (wc.getType() === 'webview') {
      // Two-finger pinch on the touchpad zooms the page, like Chrome.
      try { const z = wc.setVisualZoomLevelLimits(1, 4); if (z && z.catch) z.catch(() => {}); } catch (e) {}
      wc.on('did-finish-load', () => {
        const p = pending.get(wc.id);
        if (p && Date.now() - p.at < 120000 && Date.now() - p.at > 400) wc.send('cred:offer', { host: p.host, user: p.user });
        else if (p && Date.now() - p.at >= 120000) pending.delete(wc.id);
      });
      wc.setWindowOpenHandler(({ url }) => {
        let h = ''; try { h = new URL(url).hostname; } catch (e) {}
        if (/(^|\.)(accounts\.google\.com|appleid\.apple\.com|login\.microsoftonline\.com|login\.live\.com|auth0\.com|openai\.com)$/.test(h)) return { action: 'allow' };
        if (win) win.webContents.send('open-url', url);
        return { action: 'deny' };
      });
    }
  });

  ipcMain.handle('pick-files', async () => {
    const r = await dialog.showOpenDialog(win, {
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Media & documents', extensions: ['mp4', 'mov', 'm4v', 'webm', 'mp3', 'wav', 'm4a', 'jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'pdf', 'html'] }],
    });
    return r.canceled ? [] : r.filePaths;
  });
  ipcMain.on('open-external', (_e, url) => { if (/^https?:\/\//i.test(url)) shell.openExternal(url); });

  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: 'appMenu' },
    { label: 'File', submenu: [
      { label: 'Close Tab', accelerator: 'CmdOrCtrl+W', click: () => win && win.webContents.send('close-tab') },
    ] },
    { role: 'editMenu' },
    { label: 'View', submenu: [
      { label: 'Reload Tab', accelerator: 'CmdOrCtrl+R', click: () => win && win.webContents.send('reload-tab') },
      { type: 'separator' },
      { label: 'Zoom In', accelerator: 'CmdOrCtrl+Plus', click: () => win && win.webContents.send('zoom', 1) },
      { label: 'Zoom In ', accelerator: 'CmdOrCtrl+=', visible: false, click: () => win && win.webContents.send('zoom', 1) },
      { label: 'Zoom Out', accelerator: 'CmdOrCtrl+-', click: () => win && win.webContents.send('zoom', -1) },
      { label: 'Actual Size', accelerator: 'CmdOrCtrl+0', click: () => win && win.webContents.send('zoom', 0) },
      { type: 'separator' },
      { role: 'togglefullscreen' },
      { role: 'toggleDevTools' },
    ] },
    { role: 'windowMenu' },
  ]));

  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});

app.on('window-all-closed', () => app.quit());
