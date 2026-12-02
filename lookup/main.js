// Look Up: a small tray app for another PC. Command Deck's Send Alert pops it up on top of whatever
// is on the screen, with a chime, and the reply goes back to the deck.
// Windows: a hidden "brain" page (Firebase lives there), the pairing window, and the pop-up
// (a card plus a soft shade over every screen that clicks pass through).
const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');

if (!app.requestSingleInstanceLock()) { app.quit(); return; }
app.setAppUserModelId('com.commanddeck.lookup');

const CFG = path.join(app.getPath('userData'), 'look-up.json');
const DEFAULTS = { host: 'https://command-deck-c3000.web.app', deckId: null, name: '', chime: 'bell', volume: 0.8, shade: true, quietUntil: 0, shown: [], last: null };
let S = { ...DEFAULTS };
try { S = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(CFG, 'utf8')) }; } catch (e) { /* first run */ }
const save = () => { try { fs.writeFileSync(CFG, JSON.stringify(S, null, 1)); } catch (e) { /* read-only disk */ } };

let brain = null, pairWin = null, card = null, shades = [], tray = null, current = null, quietTimer = null;
let status = 'starting';
const preload = path.join(__dirname, 'preload.js');
const page = (f) => path.join(__dirname, 'app', f);

function startBrain() {
  if (brain && !brain.isDestroyed()) brain.destroy();
  brain = new BrowserWindow({ show: false, webPreferences: { preload, backgroundThrottling: false } });
  brain.loadFile(page('brain.html'));
  brain.webContents.on('render-process-gone', () => setTimeout(startBrain, 3000));
}
const toBrain = (ch, d) => { if (brain && !brain.isDestroyed()) brain.webContents.send(ch, d); };

function openPair() {
  if (pairWin && !pairWin.isDestroyed()) { pairWin.show(); pairWin.focus(); return; }
  pairWin = new BrowserWindow({ width: 440, height: 560, resizable: false, maximizable: false, minimizable: false, title: 'Look Up',
    autoHideMenuBar: true, backgroundColor: '#1d1b26', icon: path.join(__dirname, 'build', 'tray.png'), webPreferences: { preload } });
  pairWin.loadFile(page('pair.html'));
  pairWin.on('closed', () => { pairWin = null; });
}

// ------------------------------------------------------------------ the pop-up
function showPopup(alert) {
  current = alert;
  S.last = { at: alert.at, note: alert.note || '', from: alert.from || '' };
  save();
  const pt = screen.getCursorScreenPoint();
  const disp = screen.getDisplayNearestPoint(pt);
  if (S.shade) {
    hideShades();
    shades = screen.getAllDisplays().map((d) => {
      const w = new BrowserWindow({ ...d.bounds, frame: false, transparent: true, focusable: false, skipTaskbar: true, resizable: false,
        hasShadow: false, show: false, webPreferences: { preload } });
      w.setIgnoreMouseEvents(true);
      w.setAlwaysOnTop(true, 'screen-saver');
      w.loadFile(page('shade.html'));
      w.once('ready-to-show', () => { w.showInactive(); if (card && !card.isDestroyed()) card.moveTop(); });
      return w;
    });
  }
  const W = 520, H = 460;
  const wa = disp.workArea;
  const bounds = { width: W, height: H, x: Math.round(wa.x + (wa.width - W) / 2), y: Math.round(wa.y + wa.height * 0.44 - H / 2) };
  if (card && !card.isDestroyed()) {
    card.setBounds(bounds);
    card.webContents.send('alert', payload());
    card.showInactive();
    card.moveTop();
    return;
  }
  card = new BrowserWindow({ ...bounds, frame: false, transparent: true, resizable: false, skipTaskbar: false, minimizable: false,
    maximizable: false, show: false, title: 'Look up!', webPreferences: { preload } });
  card.setAlwaysOnTop(true, 'screen-saver');
  card.loadFile(page('popup.html'));
  card.once('ready-to-show', () => { card.webContents.send('alert', payload()); card.showInactive(); card.moveTop(); card.flashFrame(true); });
  card.on('closed', () => { card = null; hideShades(); });
}
function payload() { return { ...current, chime: S.chime, volume: S.volume, name: S.name }; }
function hideShades() { shades.forEach((w) => { if (!w.isDestroyed()) w.destroy(); }); shades = []; }
function closePopup() {
  hideShades();
  if (card && !card.isDestroyed()) card.webContents.send('leave');
  setTimeout(() => { if (card && !card.isDestroyed()) card.destroy(); }, 260);
  current = null;
}

// ------------------------------------------------------------------ tray
function quiet() { return S.quietUntil > Date.now(); }
function fmt(t) { return new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
function setQuiet(on) {
  S.quietUntil = on ? Date.now() + 3600e3 : 0;
  save();
  toBrain('quiet', S.quietUntil);
  clearTimeout(quietTimer);
  if (on) quietTimer = setTimeout(() => setQuiet(false), 3600e3 + 500);
  buildMenu();
}
function buildMenu() {
  if (!tray) return;
  const paired = !!S.deckId;
  const chimes = [['bell', 'Soft bell'], ['chirp', 'Chirp'], ['door', 'Doorbell'], ['off', 'No sound']];
  const vols = [0.4, 0.6, 0.8, 1];
  const head = paired ? (status === 'online' ? 'Paired with Command Deck' : status === 'offline' ? 'Paired · waiting for the internet' : 'Paired · connecting…') : 'Not paired yet';
  const items = [
    { label: 'Look Up', enabled: false },
    { label: head, enabled: false },
    { type: 'separator' }
  ];
  if (!paired) items.push({ label: 'Pair with Command Deck…', click: openPair });
  items.push(
    { label: 'Chime', submenu: chimes.map(([id, label]) => ({ label, type: 'radio', checked: S.chime === id, click: () => { S.chime = id; save(); } })) },
    { label: 'Chime volume', submenu: vols.map((v) => ({ label: `${Math.round(v * 100)}%`, type: 'radio', checked: Math.abs(S.volume - v) < 0.01, click: () => { S.volume = v; save(); } })) },
    { label: 'Dim the screen behind it', type: 'checkbox', checked: !!S.shade, click: (m) => { S.shade = m.checked; save(); } },
    { label: 'Start with Windows', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin, click: (m) => { app.setLoginItemSettings({ openAtLogin: m.checked }); } },
    { label: quiet() ? `Quiet until ${fmt(S.quietUntil)}` : 'Quiet for 1 hour', type: 'checkbox', checked: quiet(), enabled: paired, click: (m) => setQuiet(m.checked) },
    { type: 'separator' },
    { label: S.last ? `Last alert: ${fmt(S.last.at)}${S.last.note ? ` · "${S.last.note}"` : ''}` : 'No alerts yet', enabled: false },
    { label: 'Show a test pop-up', click: () => showPopup({ id: 'test', at: Date.now(), from: 'Test', note: 'This is what an alert looks like', test: true }) }
  );
  if (paired) items.push({ label: 'Unpair…', click: () => toBrain('unpair') });
  items.push({ type: 'separator' }, { label: 'Quit Look Up', click: () => { app.isQuitting = true; app.quit(); } });
  tray.setContextMenu(Menu.buildFromTemplate(items));
  tray.setToolTip(`Look Up · ${head}${quiet() ? ` · quiet until ${fmt(S.quietUntil)}` : ''}`);
  tray.setImage(trayIcon());
}
function trayIcon() {
  const f = quiet() || !S.deckId || status !== 'online' ? 'tray-dim.png' : 'tray.png';
  return nativeImage.createFromPath(path.join(__dirname, 'build', f));
}

// ------------------------------------------------------------------ IPC
ipcMain.handle('lu:settings', () => ({ ...S }));
ipcMain.handle('lu:pair', async (e, { code, name, host }) => {
  if (host) S.host = String(host).trim().replace(/\/+$/, '');
  S.name = String(name || '').trim().slice(0, 30) || 'Look Up';
  save();
  return new Promise((resolve) => {
    const once = (ev, r) => { ipcMain.removeListener('lu:paired', once); resolve(r); };
    ipcMain.on('lu:paired', once);
    toBrain('pair', { code, name: S.name, host: S.host });
  });
});
ipcMain.on('lu:paired', (e, r) => {
  if (r && r.ok) {
    S.deckId = r.deckId; save(); buildMenu();
    setTimeout(() => { if (pairWin && !pairWin.isDestroyed()) pairWin.close(); }, 1800);
    if (!app.getLoginItemSettings().openAtLogin) app.setLoginItemSettings({ openAtLogin: true });
  }
});
ipcMain.on('lu:status', (e, st) => { status = st; buildMenu(); });
ipcMain.on('lu:unpaired', () => { S.deckId = null; S.quietUntil = 0; save(); buildMenu(); closePopup(); openPair(); });
ipcMain.on('lu:alert', (e, a) => showPopup(a));
ipcMain.on('lu:shown', (e, ids) => { S.shown = [...new Set([...(ids || []), ...S.shown])].slice(0, 200); save(); });
ipcMain.on('lu:reply', (e, r) => {
  if (current && !current.test) toBrain('reply', { id: current.id, text: r.text, more: current.more || [] });
  closePopup();
});

app.whenReady().then(() => {
  tray = new Tray(trayIcon());
  tray.on('click', () => tray.popUpContextMenu());
  buildMenu();
  startBrain();
  if (!S.deckId) openPair();
  if (quiet()) quietTimer = setTimeout(() => setQuiet(false), S.quietUntil - Date.now() + 500);
  // Sleep and wake: restart the brain so Firestore reconnects cleanly.
  powerMonitor.on('resume', () => setTimeout(startBrain, 4000));
  powerMonitor.on('unlock-screen', () => toBrain('wake'));
  screen.on('display-removed', () => { if (current) showPopup(current); });
});
app.on('second-instance', () => { if (!S.deckId) openPair(); else if (tray) tray.popUpContextMenu(); });
app.on('window-all-closed', (e) => { /* lives in the tray */ });
