'use strict';
// 定位 KARDS 安装目录、找 UE4SS 导出的收藏 TSV、把行对齐卡表。
// 只依赖 node:fs / node:path 与 core.js，因此可以在没有 Electron 的环境里单测。
const fs = require('node:fs');
const path = require('node:path');
const KH = require('../core.js');

const TAILS = [
  ['SteamLibrary', 'steamapps', 'common', 'KARDS', 'KARDS', 'Binaries', 'Win64'],
  ['Steam', 'steamapps', 'common', 'KARDS', 'KARDS', 'Binaries', 'Win64'],
  ['SteamLibrary', 'steamapps', 'common', 'KARDS', 'Binaries', 'Win64'],
  ['Program Files (x86)', 'Steam', 'steamapps', 'common', 'KARDS', 'KARDS', 'Binaries', 'Win64'],
  ['Games', 'Steam', 'steamapps', 'common', 'KARDS', 'KARDS', 'Binaries', 'Win64']
];

function candidates(env) {
  const out = [];
  if (env) out.push(env);
  for (const d of ['C:', 'D:', 'E:', 'F:', 'G:']) {
    for (const t of TAILS) out.push(path.join(d + path.sep, ...t));
  }
  return out;
}

// 判据：装了 UE4SS 的 Win64 目录（dwmapi.dll + ue4ss/UE4SS.dll）；退一步只认可执行文件。
function findKardsRoot(env) {
  const list = candidates(env);
  for (const r of list) {
    try { if (fs.existsSync(path.join(r, 'dwmapi.dll')) && fs.existsSync(path.join(r, 'ue4ss', 'UE4SS.dll'))) return r; } catch (e) {}
  }
  for (const r of list) {
    try { if (fs.existsSync(path.join(r, 'kards-Win64-Shipping.exe'))) return r; } catch (e) {}
  }
  return null;
}

function listDumpFiles(root) {
  const out = [];
  if (!root) return out;
  const modsDir = path.join(root, 'ue4ss', 'Mods');
  let mods = [];
  try { mods = fs.readdirSync(modsDir); } catch (e) { return out; }
  for (const m of mods) {
    const dir = path.join(modsDir, m, 'Output');
    let files = [];
    try { files = fs.readdirSync(dir); } catch (e) { continue; }
    for (const f of files) {
      if (!/\.tsv$/i.test(f)) continue;
      const p = path.join(dir, f);
      try { const st = fs.statSync(p); out.push({ path: p, name: f, mod: m, mtime: st.mtimeMs, size: st.size }); } catch (e) {}
    }
  }
  out.sort((a, b) => b.mtime - a.mtime);
  return out;
}

// 取最新的、能解析出卡牌行的导出文件。
function readDump(root, cards) {
  for (const f of listDumpFiles(root)) {
    let text = '';
    try { text = fs.readFileSync(f.path, 'utf8'); } catch (e) { continue; }
    const parsed = KH.parseLibraryTsv(text);
    if (parsed.error || !parsed.rows.length) continue;
    return { file: f, parsed, joined: KH.ownedFromRows(parsed.rows, cards) };
  }
  return null;
}

module.exports = { candidates, findKardsRoot, listDumpFiles, readDump };