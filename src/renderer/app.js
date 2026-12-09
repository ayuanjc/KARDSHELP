'use strict';
/* KARDSHELP renderer — 无依赖，依赖 ../core.js 暴露的 KHCore */
var S = { cards: [], owned: [], decks: [], meta: null, apiPort: 0, ownedSource: 'bundled',
  idx: null, readiness: null, plan: null, lastAnalysis: null };
var KH = window.KHCore;
/* 预览模式：无 Electron preload 时用内联数据自建 kh 桩，方便在浏览器里验证 UI */
if (!window.kh && window.__KH_DATA__) {
  var _idx = KH.buildIndex(window.__KH_DATA__.cards, window.__KH_DATA__.owned);
  window.kh = {
    load: function () { return Promise.resolve(window.__KH_DATA__); },
    parse: function (t) { return Promise.resolve(KH.analyze(t, _idx)); },
    importCollection: function () { return Promise.resolve({ ok: false, error: '预览模式不支持导入' }); },
    resetCollection: function () { return Promise.resolve({ ok: false }); },
    readOwned: function () { return Promise.resolve({ ok: false, code: 'preview', message: '预览模式不读取游戏内存' }); },
    openExternal: function (u) { window.open(u, '_blank'); }
  };
}
function $(s, r) { return (r || document).querySelector(s); }
function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function facZh(f) { return (KH.FACTIONS[f] && KH.FACTIONS[f].zh) || f || '—'; }
var FAC_COLOR = { Soviet: '#c0392b', USA: '#2e86de', Japan: '#e67e22', Germany: '#7f8c8d', Britain: '#27ae60',
  France: '#8e44ad', Italy: '#16a085', Poland: '#d81b60', Finland: '#2980b9', Anzac: '#f39c12', Neutral: '#95a5a6', Unknown: '#c7c7cc' };

function nav(view) {
  $$('.nav-item').forEach(function (b) { b.classList.toggle('active', b.dataset.view === view); });
  $$('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'view-' + view); });
  if (view === 'meta') renderMeta();
  if (view === 'plan') renderPlan();
  if (view === 'collection') renderCollection();
  if (view === 'decks') renderDecks();
  if (view === 'api') renderApi();
}

/* ---- 卡组检查 ---- */
function runCheck() {
  var text = $('#deckInput').value.trim();
  if (!text) { $('#parseHint').textContent = '先粘贴卡组文本'; return; }
  window.kh.parse(text).then(renderResult);
}
function scoreClass(p) { return p >= 100 ? 'ok' : p >= 70 ? 'warn' : 'bad'; }

function renderResult(res) {
  var st = res.stats, rows = res.rows || [];
  var missingRows = rows.filter(function (r) { return r.missing > 0; });
  var okRows = rows.filter(function (r) { return r.missing === 0 && r.card; });
  $('#parseHint').textContent = rows.length + ' 种卡 · 缺 ' + st.totalMissing + ' 张';
  $('#resultEmpty').classList.add('hidden');
  var body = $('#resultBody');
  body.classList.remove('hidden');
  var byFac = Object.keys(st.byFaction || {}).map(function (k) { return facZh(k) + ' ' + st.byFaction[k]; }).join(' · ');
  var byRar = Object.keys(st.byRarity || {}).map(function (k) { return (KH.RARITIES[k] || k) + ' ' + st.byRarity[k]; }).join(' · ');
  var html = '<div class="score-wrap"><div><div class="score ' + scoreClass(st.completeness) + '">' + st.completeness + '%</div>' +
    '<div class="score-label">' + (st.craftable ? '收藏够齐，可以直接组这套卡组' : '现有收藏覆盖 ' + st.totalHave + ' / ' + st.totalNeed + ' 张') + '</div></div>' +
    '<div class="mini-stats"><div><strong>' + st.totalNeed + '</strong>卡组张数</div>' +
    '<div><strong>' + missingRows.length + '</strong>缺卡种数</div>' +
    '<div><strong>' + st.totalMissing + '</strong>缺卡张数</div></div></div>';
  if (missingRows.length) {
    html += '<div class="sec-title">需要补齐 · ' + missingRows.length + ' 种 / ' + st.totalMissing + ' 张</div><div class="gap-list">' +
      missingRows.map(gapRow).join('') + '</div>';
    if (byFac) html += '<div class="tiny" style="margin-top:10px">缺卡阵营：' + esc(byFac) + '</div>';
    if (byRar) html += '<div class="tiny">缺卡稀有度：' + esc(byRar) + '</div>';
    var plan = KH.gapPlan(res, S.meta, { limit: 6 });
    if (plan.items.length) {
      html += '<div class="sec-title">最该先合成 · 出场率高且这套缺<span class="tiny"> 出场率取自卡组库 ' + plan.deckCount + ' 套</span></div>' +
        '<div class="gap-list">' + plan.items.map(function (x) {
          var hot = x.inMeta;
          return '<div class="gap-row"><span class="k">' + (x.kredits == null ? '-' : x.kredits) + '</span>' +
            '<span class="nm">' + esc(x.titleZh || x.titleEn) + '<span class="meta"> 缺 ' + x.missing + '</span></span>' +
            '<span class="need">' + (hot ? '出场 ' + x.share + '%' : '卡组库未收录') + '</span>' +
            '<span class="tag ' + (hot ? 'partial' : 'unknown') + '">' + (hot ? '热门' : '冷门') + '</span></div>';
        }).join('') + '</div>';
    }
    html += '<div class="toolbar" style="margin-top:10px"><button id="btnCopyGap" class="ghost">复制缺卡清单</button></div>';
  } else {
    html += '<div class="sec-title" style="color:var(--green)">全部齐备</div>';
  }
  if (res.notFound && res.notFound.length) {
    html += '<div class="sec-title">没认出来的行 · ' + res.notFound.length + '</div><div class="gap-list">' +
      res.notFound.map(function (r) {
        return '<div class="gap-row"><span class="k">?</span><span class="nm">' + esc(r.name) + '</span>' +
          '<span class="need">' + r.count + 'x</span><span class="tag unknown">卡名未识别</span></div>';
      }).join('') + '</div>';
  }
  if (okRows.length) {
    html += '<div class="sec-title">已经有了 · ' + okRows.length + ' 种</div><div class="gap-list">' +
      okRows.map(gapRow).join('') + '</div>';
  }
  body.innerHTML = html;
  S.lastAnalysis = res;
  var cp = $('#btnCopyGap');
  if (cp) cp.addEventListener('click', function () { copyGapText(res); });
}

/* 缺卡清单复制成游戏 Copy Deck 同款格式，可直接粘回客户端核对 */
function fallbackCopy(text) {
  var ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } catch (e) {}
  document.body.removeChild(ta);
}
function copyGapText(res) {
  var lines = (res.rows || []).filter(function (r) { return r.missing > 0; }).map(function (r) {
    return r.missing + 'x (' + (r.cost == null ? 9 : r.cost) + 'K) ' + (r.titleZh || r.titleEn || r.name);
  });
  if (!lines.length) { setText('#parseHint', '没有缺卡可复制'); return; }
  var text = lines.join('\n');
  var done = function () { setText('#parseHint', '已复制 ' + lines.length + ' 行缺卡清单'); };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
  } else { fallbackCopy(text); done(); }
}

function gapRow(r) {
  var name = r.titleZh || r.name;
  var en = (r.titleEn && String(r.titleEn).toUpperCase() !== String(name).toUpperCase())
    ? ' <span class="meta">' + esc(r.titleEn) + '</span>' : '';
  var tag = r.status === 'missing' ? '<span class="tag missing">缺 ' + r.missing + '</span>'
    : r.status === 'partial' ? '<span class="tag partial">缺 ' + r.missing + '</span>'
    : r.status === 'unknown' ? '<span class="tag unknown">未知</span>' : '<span class="tag ok">齐</span>';
  return '<div class="gap-row"><span class="k">' + (r.cost == null ? '-' : r.cost) + '</span>' +
    '<span class="nm">' + esc(name) + en + '</span>' +
    '<span class="need">' + r.count + 'x · 有 ' + (r.have || 0) + '</span>' + tag + '</div>';
}

/* ---- 天梯环境 ---- */
function renderMeta() {
  var m = S.meta || { factions: [], topCards: [], curve: [] };
  var topFac = (m.factions || [])[0], hotTop = (m.topCards || [])[0];
  $('#metaStats').innerHTML =
    '<div class="stat"><div class="v">' + (m.deckCount || 0) + '</div><div class="l">纳入统计的卡组</div></div>' +
    '<div class="stat"><div class="v">' + (topFac ? esc(topFac.zh) + ' ' + topFac.share + '%' : '—') + '</div><div class="l">最热阵营</div></div>' +
    '<div class="stat"><div class="v">' + (hotTop ? hotTop.share + '%' : '—') + '</div><div class="l">出场率最高单卡</div></div>' +
    '<div class="stat"><div class="v">' + S.owned.length + '</div><div class="l">你的收藏卡种</div></div>';
  $('#metaSub').textContent = '统计口径：卡组库 ' + (m.deckCount || 0) + ' 套高评分卡组中阵营与单卡的出场比例；数据采集自 decks.kards.com（' + (m.updatedAt || '—') + '）。';
  $('#metaSource').textContent = m.updatedAt || '';
  $('#factionBars').innerHTML = (m.factions || []).map(function (f) {
    return '<div class="bar-row"><span>' + esc(f.zh) + '</span><span class="bar-track"><span class="bar-fill" style="width:' +
      Math.min(100, Math.max(2, f.share)) + '%;background:' + (FAC_COLOR[f.faction] || '#0071e3') + '"></span></span>' +
      '<span class="num">' + f.decks + ' 套 · ' + f.share + '%</span></div>';
  }).join('') || '<div class="tiny">暂无数据</div>';
  var ownedSet = {};
  S.owned.forEach(function (o) {
    if (o.titleZh) ownedSet[KH.tight(o.titleZh)] = 1;
    if (o.titleEn) ownedSet[KH.tight(o.titleEn)] = 1;
  });
  $('#hotCards').innerHTML = (m.topCards || []).slice(0, 24).map(function (c) {
    var has = ownedSet[KH.tight(c.titleZh)] || ownedSet[KH.tight(c.titleEn)];
    return '<div class="hot-row"><span class="dot" style="background:' + (FAC_COLOR[c.faction] || '#ccc') + '"></span>' +
      '<span class="nm" title="' + esc(c.titleEn) + '">' + esc(c.titleZh || c.titleEn) + '</span>' +
      '<span class="pct">' + c.share + '%' + (has ? ' ✓' : '') + '</span></div>';
  }).join('') || '<div class="tiny">暂无数据</div>';
  var curve = m.curve || [];
  var maxCopies = Math.max.apply(null, curve.map(function (c) { return c.copies; }).concat([1]));
  $('#curveBox').innerHTML = curve.map(function (c) {
    var h = Math.round((c.copies / maxCopies) * 135);
    return '<div class="curve-col"><div class="curve-bar" title="' + c.copies + ' 张" style="height:' + Math.max(2, h) + 'px"></div>' +
      '<div class="curve-k">' + c.cost + 'K</div></div>';
  }).join('');
}

/* ---- 收藏 ---- */
function renderCollection() {
  var total = 0, gold = 0, facs = {};
  S.owned.forEach(function (o) {
    total += o.total || 0; gold += o.gold || 0;
    if (o.faction) facs[o.faction] = (facs[o.faction] || 0) + 1;
  });
  var topFac = Object.keys(facs).sort(function (a, b) { return facs[b] - facs[a]; })[0];
  var st = S.idx ? KH.ownedStats(S.idx) : null;
  $('#colStats').innerHTML =
    '<div class="stat"><div class="v">' + S.owned.length + '</div><div class="l">卡种</div></div>' +
    '<div class="stat"><div class="v">' + total + '</div><div class="l">总张数</div></div>' +
    '<div class="stat"><div class="v">' + gold + '</div><div class="l">金卡</div></div>' +
    '<div class="stat"><div class="v">' + (topFac ? esc(topFac) + ' ' + facs[topFac] : '—') + '</div><div class="l">最大阵营</div></div>' +
    (st ? '<div class="stat"><div class="v">' + st.matchRate + '%</div><div class="l">对齐官方卡表</div></div>' : '');
  var q = $('#colSearch').value.trim().toLowerCase();
  var list = S.owned.slice().sort(function (a, b) {
    return (b.total || 0) - (a.total || 0) || String(a.titleZh || '').localeCompare(String(b.titleZh || ''), 'zh');
  });
  if (q) list = list.filter(function (o) {
    return String(o.titleZh || '').toLowerCase().indexOf(q) >= 0 ||
      String(o.titleEn || '').toLowerCase().indexOf(q) >= 0 ||
      String(o.faction || '').toLowerCase().indexOf(q) >= 0;
  });
  var head = '<thead><tr><th>卡名</th><th>阵营</th><th>稀有度</th><th class="num">费用</th><th class="num">普通</th><th class="num">金卡</th><th class="num">合计</th></tr></thead>';
  var rows = list.slice(0, 900).map(function (o) {
    return '<tr><td>' + esc(o.titleZh || o.titleEn) + '</td><td>' + esc(o.faction || '') + '</td>' +
      '<td>' + esc(o.rarity || '') + '</td><td class="num">' + (o.kredits == null ? '' : o.kredits) + '</td>' +
      '<td class="num">' + (o.normal || 0) + '</td><td class="num">' + (o.gold || 0) + '</td>' +
      '<td class="num">' + (o.total || 0) + '</td></tr>';
  }).join('');
  $('#colTable').innerHTML = head + '<tbody>' + rows + '</tbody>';
}

/* ---- 卡组库 ---- */
function renderDecks() {
  var sel = $('#deckFilter');
  if (sel.options.length <= 1) {
    var facs = {};
    S.decks.forEach(function (d) {
      var f = KH.factionOfDeck(d.nations).main;
      if (f) facs[f] = (facs[f] || 0) + 1;
    });
    Object.keys(facs).sort(function (a, b) { return facs[b] - facs[a]; }).forEach(function (f) {
      var o = document.createElement('option');
      o.value = f; o.textContent = facZh(f) + ' (' + facs[f] + ')';
      sel.appendChild(o);
    });
  }
  if (!S.readiness) S.readiness = KH.deckReadiness(S.decks, S.idx);
  var f = sel.value;
  var sortEl = $('#deckSort');
  var sort = sortEl ? sortEl.value : 'rate';
  var readyOnly = $('#deckReadyOnly') && $('#deckReadyOnly').checked;
  var list = S.decks.map(function (d, i) { return { d: d, r: S.readiness[i] }; }).filter(function (e) {
    if (f && KH.factionOfDeck(e.d.nations).main !== f) return false;
    if (readyOnly && e.r.completeness < 100) return false;
    return true;
  });
  if (sort === 'rate') list.sort(function (a, b) { return b.r.completeness - a.r.completeness; });
  var avg = S.readiness.length
    ? Math.round(S.readiness.reduce(function (s, x) { return s + x.completeness; }, 0) / S.readiness.length) : 0;
  $('#deckCount').textContent = list.length + ' 个卡组 · 平均可行度 ' + avg + '% · 数据源 decks.kards.com';
  $('#deckList').innerHTML = list.map(function (e) {
    var d = e.d, r = e.r;
    var fac = KH.factionOfDeck(d.nations);
    var cls = r.completeness >= 100 ? 'ok' : r.completeness >= 60 ? 'partial' : 'missing';
    var label = r.completeness >= 100 ? '已能组' : '可组 ' + r.completeness + '%';
    return '<div class="deck-card" data-url="' + esc(d.url || '') + '">' +
      '<div class="t">' + esc(d.title || d.slug) + '</div>' +
      '<div class="m">' + esc(d.author || '') + ' · ' + esc(d.nations || '') + ' · ' + (d.cardTotal || 0) + ' 张</div>' +
      '<div class="tags"><span class="tag ok">' + esc(fac.mainZh || '—') + '</span>' +
      '<span class="tag ' + cls + '">' + label + '</span>' +
      (r.missing ? '<span class="tag unknown">缺 ' + r.missing + '</span>' : '') +
      (d.rating ? '<span class="tag unknown">评分 ' + esc(d.rating) + '</span>' : '') +
      (d.views ? '<span class="tag unknown">' + esc(d.views) + ' 查看</span>' : '') +
      (d.ver ? '<span class="tag unknown">' + esc(d.ver) + '</span>' : '') + '</div></div>';
  }).join('') || '<div class="tiny">暂无卡组</div>';
}

/* ---- 合成计划（跨卡组缺口汇总） ---- */
function renderPlan() {
  if (!S.idx) return;
  if (!S.plan) S.plan = KH.craftImpact(S.decks, S.idx, { limit: 500 });
  if (!S.readiness) S.readiness = KH.deckReadiness(S.decks, S.idx);
  var p = S.plan, rd = S.readiness;
  var avg = rd.length ? Math.round(rd.reduce(function (s, x) { return s + x.completeness; }, 0) / rd.length) : 0;
  var readyN = rd.filter(function (x) { return x.completeness >= 100; }).length;
  var totalDef = p.items.reduce(function (s, e) { return s + e.deficit; }, 0);
  $('#planStats').innerHTML =
    '<div class="stat"><div class="v">' + p.totalCards + '</div><div class="l">全库缺口卡种</div></div>' +
    '<div class="stat"><div class="v">' + totalDef + '</div><div class="l">合计缺张</div></div>' +
    '<div class="stat"><div class="v">' + avg + '%</div><div class="l">平均可行度</div></div>' +
    '<div class="stat"><div class="v">' + readyN + ' / ' + rd.length + '</div><div class="l">现在就能组</div></div>';
  var sel = $('#planFaction');
  if (sel && sel.options.length <= 1) {
    var facs = {};
    p.items.forEach(function (e) { if (e.faction) facs[e.faction] = (facs[e.faction] || 0) + 1; });
    Object.keys(facs).sort(function (a, b) { return facs[b] - facs[a]; }).forEach(function (k) {
      var o = document.createElement('option');
      o.value = k; o.textContent = facZh(k) + ' (' + facs[k] + ')';
      sel.appendChild(o);
    });
  }
  var f = sel ? sel.value : '';
  var onlyUnlock = $('#planOnlyUnlock') && $('#planOnlyUnlock').checked;
  var list = p.items.filter(function (e) {
    return (!f || e.faction === f) && (!onlyUnlock || e.unlocks > 0);
  });
  $('#planHint').textContent = list.length + ' 张上榜 · 合成分 = 覆盖卡组数 × 缺口权重';
  var head = '<thead><tr><th>卡名</th><th>阵营</th><th>稀有度</th><th class="num">费</th>' +
    '<th class="num">在几套</th><th class="num">总缺</th><th class="num">优先分</th><th>解锁</th></tr></thead>';
  var rows = list.slice(0, 400).map(function (e) {
    return '<tr><td>' + esc(e.titleZh || e.titleEn) + '</td><td>' + esc(facZh(e.faction)) + '</td>' +
      '<td>' + esc(KH.RARITIES[e.rarity] || e.rarity || '') + '</td>' +
      '<td class="num">' + (e.kredits == null ? '' : e.kredits) + '</td>' +
      '<td class="num">' + e.decks + '</td><td class="num">' + e.deficit + '</td>' +
      '<td class="num">' + e.score + '</td>' +
      '<td>' + (e.unlocks ? '<span class="tag ok">齐 ' + e.unlocks + ' 套</span>' : '<span class="tiny">—</span>') + '</td></tr>';
  }).join('');
  $('#planTable').innerHTML = head + '<tbody>' + rows + '</tbody>';
}

/* ---- 本地接口 ---- */
function renderApi() {
  var base = 'http://127.0.0.1:' + S.apiPort;
  $('#apiUrl').textContent = base;
  $('#apiDocs').textContent = [
    'GET   ' + base + '/api/health',
    'GET   ' + base + '/api/collection                全部收藏（cardType / titleZh / normal / gold / total）',
    'GET   ' + base + '/api/cards?q=monty             卡池检索（1646 张）',
    'GET   ' + base + '/api/decks?faction=Japan       卡组库（按阵营过滤）',
    'GET   ' + base + '/api/meta                      阵营分布 / 高频卡 / 费用曲线',
    'GET   ' + base + '/api/readiness               卡组库每套的可行度（按你的收藏算）',
    'GET   ' + base + '/api/plan?limit=50            合成计划：补哪张卡能救活最多套卡组',
    'POST  ' + base + '/api/parse                     {"text":"4x (1K) 帝国敕令"} → 缺卡分析',
    '',
    '# 示例',
    'curl ' + base + '/api/meta',
    'curl -X POST ' + base + '/api/parse -H "content-type: application/json" -d "{\\"text\\":\\"1x (1K) MONTY\\"}"',
    '',
    '# 所有响应均为 JSON，CORS 全开，本地 agent / 脚本可直接调用。'
  ].join('\n');
}

/* ---- 主题（跟随系统 / 浅色 / 深色） ---- */
var THEME_KEY = 'kh-theme';
var THEME_LABEL = { auto: '跟随系统', light: '浅色', dark: '深色' };
function setText(sel, t) { var el = $(sel); if (el) el.textContent = t; }
function applyTheme(mode) {
  var m = mode;
  if (!m) { try { m = localStorage.getItem(THEME_KEY); } catch (e) {} }
  m = m || 'auto';
  if (m === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', m);
  try { localStorage.setItem(THEME_KEY, m); } catch (e) {}
  setText('#btnTheme', '主题：' + (THEME_LABEL[m] || THEME_LABEL.auto));
  return m;
}
function cycleTheme() {
  var cur = 'auto';
  try { cur = localStorage.getItem(THEME_KEY) || 'auto'; } catch (e) {}
  applyTheme(cur === 'auto' ? 'light' : cur === 'light' ? 'dark' : 'auto');
}

/* ---- 一键读取（走 UE4SS 导出的内存快照） ---- */
var READ_STEPS_TEXT = [
  '1. KARDS 用 Steam 启动：steam://rungameid/544810（Win64 目录需已装 UE4SS 与 KARDS_Export 模组）',
  '2. 进游戏后打开一次「收藏」界面，让客户端把卡牌列表读进内存',
  '3. 模组会自动写出 ue4ss/Mods/KARDS_Export/Output/kards_collection.tsv（游戏里按 F7 也能手动导出）',
  '4. 回到本工具点「一键读取我的收藏」'
];
var READ_HELP = '原理：客户端把收藏放在内存 CardLibrary.filteredCardsOrdered 里，每条是 LibraryCard 结构（deck_id / card_type / count / gold_card_count / wanted_card_count）。本工具用 UE4SS 的 Lua 模组把这段结构写成 TSV，再按卡 ID 对齐官方卡表，得到中文名、阵营、稀有度与费用。全程离线：不登录账号、不发网络请求。装好模组后，每次只需进一次收藏界面再点按钮。';
function renderReadSteps() {
  var box = $('#readSteps');
  if (box) box.innerHTML = READ_STEPS_TEXT.map(function (t) { return '<div>' + esc(t) + '</div>'; }).join('');
  var help = $('#readHelp');
  if (help) help.textContent = READ_HELP;
}
function readOwned() {
  var btn = $('#btnRead');
  if (btn) btn.disabled = true;
  setText('#readStatus', '正在查找游戏导出文件…');
  var slow = setTimeout(function () { setText('#readStatus', '等待游戏写出导出文件（最多 3 分钟）…'); }, 6000);
  var p = window.kh.readOwned({ launch: true, waitMs: 180000 });
  Promise.resolve(p).then(function (res) {
    clearTimeout(slow);
    if (btn) btn.disabled = false;
    if (res && res.ok) {
      setText('#readStatus', '已读取 ' + res.count + ' 条 · 匹配 ' + res.matched + (res.unmatchedCount ? ' · 未匹配 ' + res.unmatchedCount : ''));
      setText('#readFile', (res.mod || '') + ' · ' + String(res.file || '').split(/[\\/]/).pop());
      window.kh.load().then(function (data) {
        S.owned = data.owned || []; S.ownedSource = data.ownedSource || 'user';
        setText('#ownedBadge', '收藏 ' + S.owned.length + ' 种 (已读取)');
        renderCollection(); renderMeta();
      });
      return;
    }
    var map = {
      preview: '预览模式不读取游戏内存',
      'no-kards': '没找到 KARDS 安装目录（可设环境变量 KH_KARDS_DIR 指定）',
      'no-dump': '还没有导出文件：按上面步骤进一次收藏界面',
      stale: '导出文件太旧，请重新进游戏导出',
      timeout: '等待超时：确认游戏已启动并进过收藏界面',
      empty: '导出文件里没有卡牌'
    };
    setText('#readStatus', (res && (res.message || map[res.code])) || '读取失败');
  }).catch(function (e) {
    clearTimeout(slow);
    if (btn) btn.disabled = false;
    setText('#readStatus', '读取出错：' + (e && e.message));
  });
}

/* ---- 导入 CSV ---- */
function parseCsv(text) {
  var lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(function (l) { return l.trim(); });
  if (!lines.length) return [];
  function splitLine(line) {
    var out = [], cur = '', q = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (ch === '"') { q = !q; continue; }
      if (ch === ',' && !q) { out.push(cur); cur = ''; continue; }
      cur += ch;
    }
    out.push(cur);
    return out.map(function (s) { return s.trim(); });
  }
  var head = splitLine(lines[0]);
  return lines.slice(1).map(function (l) {
    var cells = splitLine(l), o = {};
    head.forEach(function (h, i) { o[h] = cells[i]; });
    return o;
  });
}

function importFile(file) {
  file.text().then(function (text) {
    var rows;
    try { rows = /\.json$/i.test(file.name) ? JSON.parse(text) : parseCsv(text); }
    catch (e) { alert('文件解析失败：' + e.message); return; }
    window.kh.importCollection(rows).then(function (res) {
      if (res && res.ok) {
        window.kh.load().then(function (data) {
          S.owned = data.owned || []; S.ownedSource = data.ownedSource || 'user';
          $('#ownedBadge').textContent = '收藏 ' + S.owned.length + ' 种';
          renderCollection(); renderMeta();
          alert('已导入 ' + res.count + ' 条收藏');
        });
        return;
      }
      alert('导入失败：' + ((res && res.error) || '没有识别到任何行'));
    });
  });
}

/* ---- 启动 ---- */
function boot() {
  var loading = window.__KH_DATA__ ? Promise.resolve(window.__KH_DATA__) : window.kh.load();
  loading.then(function (data) {
    S.cards = data.cards || []; S.owned = data.owned || []; S.decks = data.decks || [];
    S.meta = data.meta || null; S.apiPort = data.apiPort; S.ownedSource = data.ownedSource || 'bundled';
    S.idx = KH.buildIndex(S.cards, S.owned);
    S.readiness = null; S.plan = null;
    $('#ownedBadge').textContent = '收藏 ' + S.owned.length + ' 种' + (S.ownedSource === 'user' ? ' (已导入)' : '');
    $('#apiBadge').textContent = 'API :' + S.apiPort;
    $$('.nav-item').forEach(function (b) { b.addEventListener('click', function () { nav(b.dataset.view); }); });
    $('#btnCheck').addEventListener('click', runCheck);
    $('#btnClear').addEventListener('click', function () {
      $('#deckInput').value = ''; $('#parseHint').textContent = '';
      $('#resultBody').classList.add('hidden'); $('#resultEmpty').classList.remove('hidden');
    });
    $('#btnSample').addEventListener('click', function () {
      var d = (S.decks || [])[0];
      if (d && d.cards && d.cards.length) {
        $('#deckInput').value = d.cards.map(function (c) {
          return c.count + 'x (' + (c.kredits == null ? 9 : c.kredits) + 'K) ' + (c.titleZh || c.name);
        }).join('\n');
      } else {
        $('#deckInput').value = '1x (1K) 蒙哥马利\n1x (1K) 第 85 先锋连\n4x (1K) 第 46 突击队';
      }
      runCheck();
    });
    if ($('#btnReset')) $('#btnReset').addEventListener('click', function () {
      if (!window.confirm('恢复内置收藏快照？导入的收藏会被清除。')) return;
      window.kh.resetCollection().then(function (res) {
        if (!res || !res.ok) { alert('恢复失败（预览模式不写盘）'); return; }
        window.kh.load().then(function (data) {
          S.owned = data.owned || []; S.ownedSource = data.ownedSource || 'bundled';
          $('#ownedBadge').textContent = '收藏 ' + S.owned.length + ' 种';
          renderCollection(); renderMeta();
          alert('已恢复内置收藏');
        });
      });
    });
    if ($('#btnTheme')) $('#btnTheme').addEventListener('click', cycleTheme);
    if ($('#btnRead')) $('#btnRead').addEventListener('click', readOwned);
    if ($('#btnReadHelp')) $('#btnReadHelp').addEventListener('click', function () {
      var h = $('#readHelp'); if (h) h.classList.toggle('hidden');
    });
    renderReadSteps();
    applyTheme();
    $('#colSearch').addEventListener('input', renderCollection);
    $('#deckFilter').addEventListener('change', renderDecks);
    if ($('#deckSort')) $('#deckSort').addEventListener('change', renderDecks);
    if ($('#deckReadyOnly')) $('#deckReadyOnly').addEventListener('change', renderDecks);
    if ($('#planFaction')) $('#planFaction').addEventListener('change', renderPlan);
    if ($('#planOnlyUnlock')) $('#planOnlyUnlock').addEventListener('change', renderPlan);
    $('#btnImport').addEventListener('click', function () { $('#fileInput').click(); });
    $('#fileInput').addEventListener('change', function (e) { if (e.target.files[0]) importFile(e.target.files[0]); });
    $('#deckList').addEventListener('click', function (e) {
      var card = e.target.closest ? e.target.closest('.deck-card') : null;
      if (card && card.dataset.url) window.kh.openExternal(card.dataset.url);
    });
    renderCollection(); renderMeta(); renderDecks(); renderApi();
  }).catch(function (e) {
    document.body.innerHTML = '<pre style="padding:24px;color:#c0392b">加载失败：' + (e && e.message) + '</pre>';
  });
}
document.addEventListener('DOMContentLoaded', boot);
