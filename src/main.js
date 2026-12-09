'use strict';
const { app, BrowserWindow, ipcMain, shell, Menu, nativeTheme } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const KH = require('./core.js');
const reader = require('./node/reader.js');
// 调试日志：默认关闭，避免长期运行时 app.log 无限增长。用 KH_DEBUG=1 或 --dev 开启。
const LOGFILE = path.join(__dirname, '..', 'app.log');
const DEBUG = process.env.KH_DEBUG === '1' || process.argv.includes('--dev');
function log() {
  if (!DEBUG) return;
  try { fs.appendFileSync(LOGFILE, new Date().toISOString() + ' ' + Array.prototype.slice.call(arguments).join(' ') + '\n'); } catch (e) {}
}

const API_PORT_START = 47821;
let win = null;
let apiServer = null;
let apiPort = 0;
const state = { cards: [], owned: [], decks: [], meta: null, idx: null };
const userDataFile = () => path.join(app.getPath('userData'), 'collection.json');

// ---------- 读取客户端内存导出（UE4SS 模组写出的 TSV） ----------
const READ_FRESH_MS = 10 * 60 * 1000;
const READ_STEPS = [
  '1. KARDS 需由 Steam 启动（steam://rungameid/544810），Win64 目录已装 UE4SS 与 KARDS_Export 模组',
  '2. 进游戏后打开一次「收藏」界面，让客户端把卡牌列表加载进内存',
  '3. 模组在 20 秒内把收藏写成 ue4ss/Mods/KARDS_Export/Output/kards_collection.tsv',
  '4. 回到本工具点「一键读取我的收藏」：自动找最新导出、对齐卡表、写入本地收藏'
];

// 目录探测与导出扫描集中在 src/node/reader.js（可脱离 Electron 单测）。
function findKardsRoot() { return reader.findKardsRoot(process.env.KH_KARDS_DIR); }
function readDumpOwned(root) { return reader.readDump(root, state.cards); }

function importDump(hit) {
  const rows = hit.joined.rows;
  if (!rows.length) return { ok: false, code: 'empty', message: '导出文件里没有卡牌行', steps: READ_STEPS };
  fs.mkdirSync(path.dirname(userDataFile()), { recursive: true });
  fs.writeFileSync(userDataFile(), JSON.stringify(rows), 'utf8');
  loadData();
  return {
    ok: true, count: rows.length, matched: hit.joined.matched,
    unmatchedCount: hit.joined.unmatched.length, unmatched: hit.joined.unmatched.slice(0, 40),
    file: hit.file.path, mod: hit.file.mod, mtime: new Date(hit.file.mtime).toISOString()
  };
}

function readJsonArray(file) {
  try {
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) { return []; }
}

function loadData() {
  const dir = path.join(__dirname, '..', 'app', 'data');
  state.cards = readJsonArray(path.join(dir, 'cards.json'));
  const bundledOwned = readJsonArray(path.join(dir, 'owned.json'));
  const userOwned = readJsonArray(userDataFile());
  state.owned = userOwned.length ? userOwned : bundledOwned;
  state.decks = readJsonArray(path.join(dir, 'decks.json'));
  state.idx = KH.buildIndex(state.cards, state.owned);
  state.meta = KH.computeMeta(state.decks, state.idx);
  return {
    cards: state.cards.length,
    owned: state.owned.length,
    ownedSource: userOwned.length ? 'user' : 'bundled',
    decks: state.decks.length
  };
}

function json(res, code, body) {
  const data = JSON.stringify(body);
  res.writeHead(code, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'cache-control': 'no-store'
  });
  res.end(data);
}

function readBody(req) {
  return new Promise((resolve) => {
    let buf = '';
    req.on('data', (c) => { buf += c; if (buf.length > 2e6) req.destroy(); });
    req.on('end', () => resolve(buf));
    req.on('error', () => resolve(''));
  });
}

function startApi() {
  return new Promise((resolve) => {
    const tryPort = (port) => {
      const srv = http.createServer(async (req, res) => {
        const url = new URL(req.url, 'http://127.0.0.1');
        if (req.method === 'OPTIONS') return json(res, 204, {});
        try {
          if (url.pathname === '/api/health') {
            return json(res, 200, { ok: true, app: 'KARDSHELP', version: app.getVersion(), port: apiPort,
              counts: { cards: state.cards.length, owned: state.owned.length, decks: state.decks.length } });
          }
          if (url.pathname === '/api/cards') {
            const q = (url.searchParams.get('q') || '').toLowerCase();
            let list = state.cards;
            if (q) list = list.filter(c => (c.titleZh || '').toLowerCase().includes(q) || (c.titleEn || '').toLowerCase().includes(q) || (c.slug || '').includes(q));
            const limit = Math.min(2000, parseInt(url.searchParams.get('limit') || '2000', 10));
            return json(res, 200, { total: list.length, items: list.slice(0, limit) });
          }
          if (url.pathname === '/api/collection') {
            return json(res, 200, { total: state.owned.length, stats: KH.ownedStats(state.idx), items: state.owned });
          }
          if (url.pathname === '/api/decks') {
            const faction = url.searchParams.get('faction');
            let list = state.decks;
            if (faction) list = list.filter(d => (KH.factionOfDeck(d.nations).main || '') === faction);
            return json(res, 200, { total: list.length, items: list });
          }
          if (url.pathname === '/api/meta') return json(res, 200, state.meta);
          if (url.pathname === '/api/readiness') {
            return json(res, 200, { total: state.decks.length, items: KH.deckReadiness(state.decks, state.idx) });
          }
          if (url.pathname === '/api/plan') {
            const limit = Math.min(500, parseInt(url.searchParams.get('limit') || '50', 10));
            return json(res, 200, KH.craftImpact(state.decks, state.idx, { limit }));
          }
          if (url.pathname === '/api/parse' || url.pathname === '/api/gaps') {
            let text = url.searchParams.get('text') || url.searchParams.get('code');
            if (req.method === 'POST') {
              const raw = await readBody(req);
              try { const body = JSON.parse(raw || '{}'); text = body.text || body.code || text; } catch (e) { text = text || raw; }
            }
            if (!text) return json(res, 400, { error: 'missing text' });
            return json(res, 200, KH.analyze(text, state.idx));
          }
          return json(res, 404, { error: 'not found', paths: ['/api/health', '/api/cards', '/api/collection', '/api/decks', '/api/meta', '/api/readiness', '/api/plan', '/api/parse'] });
        } catch (e) {
          return json(res, 500, { error: String(e && e.message || e) });
        }
      });
      srv.once('error', () => { if (port < API_PORT_START + 20) tryPort(port + 1); else resolve(0); });
      srv.listen(port, '127.0.0.1', () => { apiServer = srv; apiPort = port; resolve(port); });
    };
    tryPort(API_PORT_START);
  });
}

function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 800, minWidth: 940, minHeight: 620,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#141416' : '#f5f5f7',
    show: false,
    title: 'KARDSHELP',
    autoHideMenuBar: true,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  Menu.setApplicationMenu(null);
  win.webContents.on('did-finish-load', () => log('renderer loaded'));
  win.webContents.on('console-message', (e, lvl, msg) => log('[renderer:' + lvl + '] ' + msg));
  win.webContents.on('render-process-gone', (e, d) => log('renderer-gone ' + JSON.stringify(d)));
  win.webContents.on('preload-error', (e, p, err) => log('preload-error ' + p + ' ' + err));
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.once('ready-to-show', () => win.show());
  log('window created');
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  if (process.argv.includes('--dev')) win.webContents.openDevTools({ mode: 'detach' });
}

app.whenReady().then(async () => {
  log('whenReady', JSON.stringify(process.versions.electron));
  const info = loadData();
  log('data', JSON.stringify(info));
  const port = await startApi();
  log('api port=' + port);
  ipcMain.handle('kh:load', () => ({
    cards: state.cards, owned: state.owned, decks: state.decks, meta: state.meta,
    ownedSource: info.ownedSource, apiPort: port, version: app.getVersion()
  }));
  ipcMain.handle('kh:parse', (_e, text) => KH.analyze(text, state.idx));
  ipcMain.handle('kh:importCollection', (_e, rows) => {
    // rows: [{cardType, normal, gold}] or owned-shaped objects
    const norm = (rows || []).map(r => ({
      cardType: r.cardType || r.card_type || '',
      titleZh: r.titleZh || r['中文名'] || '', titleEn: r.titleEn || r['英文名'] || '',
      faction: r.faction || r['阵营'] || '', rarity: r.rarity || r['稀有度'] || '',
      kredits: r.kredits ?? r['费用'] ?? null, attack: r.attack ?? r['攻击'] ?? null, defense: r.defense ?? r['防御'] ?? null,
      set: r.set || r['卡包'] || '', normal: Number(r.normal ?? r['普通数量'] ?? 0), gold: Number(r.gold ?? r['金卡数量'] ?? 0),
      total: Number(r.total ?? r['合计'] ?? (Number(r.normal ?? 0) + Number(r.gold ?? 0))), match: r.match || ''
    })).filter(r => r.cardType);
    if (!norm.length) return { ok: false, error: 'no rows' };
    fs.mkdirSync(path.dirname(userDataFile()), { recursive: true });
    fs.writeFileSync(userDataFile(), JSON.stringify(norm, null, 0), 'utf8');
    loadData();
    return { ok: true, count: norm.length };
  });
  ipcMain.handle('kh:resetCollection', () => {
    try { fs.unlinkSync(userDataFile()); } catch (e) {}
    loadData();
    return { ok: true };
  });
  ipcMain.handle('kh:readOwned', async (_e, opts) => {
    const o = opts || {};
    const root = findKardsRoot();
    if (!root) return { ok: false, code: 'no-kards', message: '没找到 KARDS 安装目录（可设环境变量 KH_KARDS_DIR）', steps: READ_STEPS };
    let hit = readDumpOwned(root);
    if (hit && Date.now() - hit.file.mtime < READ_FRESH_MS) {
      const r = importDump(hit); r.root = root; r.fresh = true; return r;
    }
    if (!o.launch) {
      return { ok: false, code: hit ? 'stale' : 'no-dump', root,
        file: hit ? hit.file.path : null,
        ageSec: hit ? Math.round((Date.now() - hit.file.mtime) / 1000) : null,
        message: hit ? '导出文件太旧，需要重新导出' : '没找到任何导出文件', steps: READ_STEPS };
    }
    const baseline = hit ? hit.file.mtime : 0;
    try { shell.openExternal('steam://rungameid/544810'); } catch (e) {}
    const waitMs = Math.min(300000, Math.max(30000, Number(o.waitMs) || 180000));
    const t0 = Date.now();
    while (Date.now() - t0 < waitMs) {
      await new Promise(r => setTimeout(r, 2000));
      const h2 = readDumpOwned(root);
      if (h2 && h2.file.mtime > baseline + 1000) {
        const r = importDump(h2);
        r.root = root; r.fresh = true; r.waitedSec = Math.round((Date.now() - t0) / 1000);
        return r;
      }
    }
    return { ok: false, code: 'timeout', root, file: hit ? hit.file.path : null,
      waitedSec: Math.round((Date.now() - t0) / 1000),
      message: '等待导出超时（没进收藏界面，或模组没启用）', steps: READ_STEPS };
  });
  ipcMain.handle('kh:openExternal', (_e, url) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); });
  createWindow();
  log('createWindow returned');
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => {
  if (apiServer) try { apiServer.close(); } catch (e) {}
  if (process.platform !== 'darwin') app.quit();
});
