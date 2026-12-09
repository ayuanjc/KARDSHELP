// KARDSHELP core — deck parsing, collection matching, meta statistics.
// Pure JS, no dependencies. Loaded by the Electron main process, the renderer and the CLI.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.KHCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const FACTIONS = {
    Soviet: { zh: '苏联', order: 1, code: 'SU' },
    USA: { zh: '美国', order: 2, code: 'US' },
    Japan: { zh: '日本', order: 3, code: 'JP' },
    Germany: { zh: '德国', order: 4, code: 'DE' },
    Britain: { zh: '英国', order: 5, code: 'UK' },
    France: { zh: '法国', order: 6, code: 'FR' },
    Italy: { zh: '意大利', order: 7, code: 'IT' },
    Poland: { zh: '波兰', order: 8, code: 'PL' },
    Finland: { zh: '芬兰', order: 9, code: 'FI' },
    Anzac: { zh: '澳新', order: 10, code: 'AN' },
    Neutral: { zh: '中立', order: 11, code: 'NE' }
  };
  const TYPES = { infantry: '步兵', tank: '坦克', artillery: '火炮', fighter: '战斗机', bomber: '轰炸机', order: '指令', countermeasure: '反制', location: '地点' };
  const RARITIES = { Standard: '标准', Limited: '限定', Special: '特殊', Elite: '精英' };

  function norm(s) {
    return String(s || '')
      .toUpperCase()
      .replace(/[’‘]/g, "'")
      .replace(/&/g, ' AND ')
      .replace(/[^0-9A-Z\u4e00-\u9fff]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function tight(s) { return norm(s).replace(/ /g, ''); }

  // index: cards (pool) + owned (player collection)
  function buildIndex(cards, owned) {
    const byName = new Map(), byTight = new Map(), byImport = new Map(), bySlug = new Map();
    for (const c of cards) {
      for (const t of [c.titleZh, c.titleEn]) {
        if (!t) continue;
        byName.set(norm(t), c); byTight.set(tight(t), c);
      }
      if (c.importId) byImport.set(String(c.importId), c);
      if (c.slug) bySlug.set(c.slug, c);
    }
    // owned 索引：slug（官网 api id，来自 join_result 对齐）、cardType 归一化 key、卡名。
    const ownedBySlug = new Map(), ownedByName = new Map(), ownedByType = new Map(), ownedByKey = new Map();
    for (const o of owned) {
      ownedByType.set(o.cardType, o);
      if (o.slug) ownedBySlug.set(o.slug, o);
      const k = keyOf(o.cardType);
      if (k && !ownedByKey.has(k)) ownedByKey.set(k, o);
      for (const t of [o.titleZh, o.titleEn, o.apiTitleZh, o.apiTitleEn]) {
        if (!t) continue;
        const n = norm(t);
        if (!ownedByName.has(n)) ownedByName.set(n, o);
      }
    }
    return { cards, owned, byName, byTight, byImport, bySlug, ownedBySlug, ownedByName, ownedByType, ownedByKey };
  }

  function lookupCard(idx, name) {
    if (!name) return null;
    const n = String(name).trim();
    return idx.byName.get(norm(n)) || idx.byTight.get(tight(n)) || idx.byImport.get(n) || null;
  }
  // 三路合并：卡名 → 官网 slug → cardType 归一化 key。名字优先，因为库存里的名字本身来自官网卡表。
  function ownedOf(idx, card) {
    if (!card) return null;
    const byName = (card.titleZh && idx.ownedByName.get(norm(card.titleZh))) ||
      (card.titleEn && idx.ownedByName.get(norm(card.titleEn)));
    if (byName) return byName;
    const s = card.slug || card.id;
    if (s) {
      const hit = idx.ownedBySlug.get(s) || idx.ownedByKey.get(keyOf(s));
      if (hit) return hit;
    }
    if (card.importId) return idx.ownedByKey.get(keyOf(card.importId)) || null;
    return null;
  }

  function lookupById(idx, slug) {
    if (!slug) return null;
    return idx.bySlug.get(slug) || null;
  }

  // Parse KARDS client "Copy Deck" text: lines like "4x (1K) 卡名" / "1x (3K) Monty"
  function parseDeckText(text) {
    const out = [];
    const unknown = [];
    const lines = String(text || '').split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.replace(/\s+/g, ' ').trim();
      if (!line) continue;
      let m = line.match(/^(\d+)\s*x\s*\(\s*(\d+)\s*K\s*\)\s*(.+)$/i);
      if (!m) m = line.match(/^(\d+)\s*x\s+(.+)$/i);
      if (!m) {
        if (/headquarters|总部/i.test(line)) continue;
        unknown.push({ raw: line, reason: 'unparsed' });
        continue;
      }
      out.push({ count: parseInt(m[1], 10), cost: m[2] ? parseInt(m[2], 10) : null, name: m[3].trim(), raw: line });
    }
    return { entries: out, unknown };
  }

  function analyze(text, idx) {
    const parsed = parseDeckText(text);
    const rows = [];
    const notFound = [];
    let totalNeed = 0, totalHave = 0, totalMissing = 0;
    const byFaction = {}, byRarity = {};
    for (const e of parsed.entries) {
      const card = lookupCard(idx, e.name);
      if (!card) {
        notFound.push({ name: e.name, count: e.count, cost: e.cost });
        rows.push({ name: e.name, count: e.count, cost: e.cost, card: null, owned: 0, missing: 0, status: 'unknown' });
        continue;
      }
      totalNeed += e.count;
      const own = ownedOf(idx, card);
      const have = own ? (own.normal || 0) + (own.gold || 0) : 0;
      totalHave += Math.min(have, e.count);
      const missing = Math.max(0, e.count - have);
      totalMissing += missing;
      const fac = card.faction || 'Neutral';
      const rar = card.rarity || 'Standard';
      if (missing > 0) {
        byFaction[fac] = (byFaction[fac] || 0) + missing;
        byRarity[rar] = (byRarity[rar] || 0) + missing;
      }
      rows.push({
        name: e.name, count: e.count, cost: card.kredits, card, have, owned: have,
        missing, status: missing === 0 ? 'ok' : have > 0 ? 'partial' : 'missing',
        goldOwned: own ? own.gold || 0 : 0, titleZh: card.titleZh, titleEn: card.titleEn,
        faction: fac, rarity: rar, type: card.type, image: card.image, slug: card.slug
      });
    }
    rows.sort((a, b) => (b.missing - a.missing) || ((a.cost || 0) - (b.cost || 0)));
    const curve = [0, 0, 0, 0, 0, 0, 0, 0];
    for (const r of rows) { const k = Math.min(7, r.cost == null ? 7 : r.cost); curve[k] += r.count; }
    const uniqueNeeded = rows.filter(r => r.card).length;
    const ownedUnique = rows.filter(r => r.card && r.have > 0).length;
    return {
      rows, notFound, curve,
      stats: {
        totalNeed, totalHave, totalMissing,
        uniqueNeeded, ownedUnique,
        unknownLines: notFound.length,
        completeness: totalNeed ? Math.round(((totalNeed - totalMissing) / totalNeed) * 100) : 0,
        byFaction, byRarity,
        craftable: totalMissing === 0
      }
    };
  }

  function factionOfDeck(nations) {
    const s = String(nations || '');
    const m = s.match(/(BRITAIN|GERMANY|SOVIET UNION|UNITED STATES|JAPAN|FRANCE|ITALY|POLAND|FINLAND|ANZAC|NEUTRAL)\s*\((\d+)\)/i);
    if (!m) return { main: null, mainZh: null, allied: null };
    const keyMap = { 'BRITAIN': 'Britain', 'GERMANY': 'Germany', 'SOVIET UNION': 'Soviet', 'UNITED STATES': 'USA', 'JAPAN': 'Japan', 'FRANCE': 'France', 'ITALY': 'Italy', 'POLAND': 'Poland', 'FINLAND': 'Finland', 'ANZAC': 'Anzac', 'NEUTRAL': 'Neutral' };
    const main = keyMap[m[1].toUpperCase()] || null;
    return { main, mainZh: main ? FACTIONS[main].zh : null, allied: s };
  }

  // Environment statistics over the bundled deck library
  function computeMeta(decks, idx) {
    const factionCount = {}, factionCards = {}, cardUse = {}, cardCount = {}, costSum = [0,0,0,0,0,0,0,0];
    const n = decks.length || 1;
    for (const d of decks) {
      const f = factionOfDeck(d.nations);
      const key = f.main || 'Unknown';
      factionCount[key] = (factionCount[key] || 0) + 1;
      factionCards[key] = (factionCards[key] || 0) + (d.cardTotal || 0);
      for (const c of d.cards || []) {
        const k = c.slug || c.name;
        cardUse[k] = (cardUse[k] || 0) + 1;
        cardCount[k] = (cardCount[k] || 0) + (c.count || 0);
        const cost = c.kredits == null ? 7 : Math.min(7, c.kredits);
        costSum[cost] += c.count || 0;
      }
    }
    const factions = Object.keys(factionCount).map(k => ({
      faction: k, zh: FACTIONS[k] ? FACTIONS[k].zh : k,
      decks: factionCount[k], share: +(factionCount[k] / n * 100).toFixed(1), cards: factionCards[k] || 0
    })).sort((a, b) => b.decks - a.decks);
    const topCards = Object.keys(cardUse).map(k => {
      const c = idx.byName.size ? null : null;
      const card = (idx.cards || []).find(x => x.slug === k) || null;
      return {
        slug: k, uses: cardUse[k], copies: cardCount[k],
        share: +(cardUse[k] / n * 100).toFixed(1),
        titleZh: card ? card.titleZh : k, titleEn: card ? card.titleEn : k,
        faction: card ? card.faction : null, kredits: card ? card.kredits : null,
        rarity: card ? card.rarity : null, type: card ? card.type : null, image: card ? card.image : null
      };
    }).sort((a, b) => b.uses - a.uses || b.copies - a.copies);
    const totalCards = costSum.reduce((a, b) => a + b, 0) || 1;
    return {
      deckCount: decks.length,
      factions, topCards,
      curve: costSum.map((v, i) => ({ cost: i, copies: v, share: +(v / totalCards * 100).toFixed(1) })),
      updatedAt: new Date().toISOString().slice(0, 10)
    };
  }

  // ---- 合成优先级：把「这套缺什么」和「天梯环境多热」交叉排序 ----
  // 返回 items 按 score 降序；score = 出场率% × 缺口权重（缺 2 张以上记双倍）。inMeta=false 表示这张卡不在卡组库里统计过。
  function gapPlan(analysis, meta, opts) {
    const limit = (opts && opts.limit) || 12;
    const usage = new Map();
    ((meta && meta.topCards) || []).forEach(c => usage.set(c.slug, c));
    const out = [];
    ((analysis && analysis.rows) || []).forEach(r => {
      if (!r.card || !r.missing || r.missing <= 0) return;
      const u = usage.get(r.card.slug) || null;
      const share = u ? u.share : 0;
      out.push({
        slug: r.card.slug, titleZh: r.card.titleZh, titleEn: r.card.titleEn,
        faction: r.card.faction, rarity: r.card.rarity, kredits: r.card.kredits, type: r.card.type,
        need: r.count, have: r.have || 0, missing: r.missing,
        share: share, uses: u ? u.uses : 0, inMeta: !!u,
        score: +(share * (r.missing > 1 ? 2 : 1)).toFixed(1)
      });
    });
    out.sort((a, b) => b.score - a.score || b.missing - a.missing);
    return {
      deckCount: (meta && meta.deckCount) || 0,
      total: out.length,
      hot: out.filter(x => x.inMeta).length,
      items: out.slice(0, limit)
    };
  }

  // ---- 卡组库可行度：每套卡组在你的收藏下能凑多少 ----
  function deckReadiness(decks, idx) {
    return (decks || []).map((d, i) => {
      let need = 0, have = 0, missing = 0, unknown = 0;
      const gaps = [];
      for (const c of d.cards || []) {
        const cnt = c.count || 0;
        need += cnt;
        const card = (c.slug && lookupById(idx, c.slug)) || lookupCard(idx, c.name || c.titleZh || c.titleEn);
        if (!card) { unknown += cnt; continue; }
        const o = ownedOf(idx, card);
        const owned = o ? (o.normal || 0) + (o.gold || 0) : 0;
        const m = Math.max(0, cnt - owned);
        have += Math.min(owned, cnt);
        missing += m;
        if (m > 0) gaps.push({ slug: card.slug, titleZh: card.titleZh, missing: m });
      }
      const known = Math.max(1, need - unknown);
      return {
        index: i, slug: d.slug, title: d.title, url: d.url, author: d.author,
        faction: factionOfDeck(d.nations).main,
        need, have, missing, unknown,
        completeness: Math.round((have / known) * 100),
        gaps: gaps.sort((a, b) => b.missing - a.missing)
      };
    });
  }

  // ---- 跨卡组合成收益：补哪张卡能同时改善最多卡组 ----
  // 对卡组库里所有缺卡聚合：decks=出现在几套里、deficit=总缺张、unlocks=补上后能直接凑齐的套数。
  function craftImpact(decks, idx, opts) {
    const limit = (opts && opts.limit) || 40;
    const acc = new Map();
    const gapSlugs = [];          // 每套卡组还缺哪些 slug
    const list = decks || [];
    for (const d of list) {
      const gaps = new Set();
      for (const c of d.cards || []) {
        const card = (c.slug && lookupById(idx, c.slug)) || lookupCard(idx, c.name || c.titleZh || c.titleEn);
        if (!card) continue;
        const o = ownedOf(idx, card);
        const have = o ? (o.normal || 0) + (o.gold || 0) : 0;
        const m = Math.max(0, (c.count || 0) - have);
        if (m <= 0) continue;
        gaps.add(card.slug);
        const e = acc.get(card.slug) || {
          slug: card.slug, titleZh: card.titleZh, titleEn: card.titleEn,
          faction: card.faction, rarity: card.rarity, kredits: card.kredits,
          decks: 0, copies: 0, deficit: 0
        };
        e.decks++; e.copies += c.count || 0; e.deficit += m;
        acc.set(card.slug, e);
      }
      gapSlugs.push(gaps);
    }
    const out = Array.from(acc.values());
    const n = list.length || 1;
    for (const e of out) {
      e.share = +(e.decks / n * 100).toFixed(1);
      // 补上这张卡后，只有一种缺口的卡组会立刻齐备
      e.unlocks = gapSlugs.filter(g => g.size === 1 && g.has(e.slug)).length;
      e.score = +(e.decks * (1 + (e.unlocks ? 0.5 : 0)) * (e.deficit > 1 ? 1.2 : 1)).toFixed(1);
    }
    out.sort((a, b) => b.score - a.score || b.decks - a.decks || b.deficit - a.deficit);
    return {
      deckCount: list.length, totalCards: out.length,
      unlockCards: out.filter(e => e.unlocks > 0).length,
      items: out.slice(0, limit)
    };
  }

  // ---- 收藏概况（含官网卡表对齐率）----
  function ownedStats(idx) {
    let copies = 0, gold = 0, slugged = 0;
    const byFaction = {}, byRarity = {};
    (idx.owned || []).forEach(o => {
      copies += o.total || 0;
      gold += o.gold || 0;
      if (o.slug) slugged++;
      const fa = o.faction || '未知';
      byFaction[fa] = (byFaction[fa] || 0) + 1;
      const ra = o.rarity || '未知';
      byRarity[ra] = (byRarity[ra] || 0) + 1;
    });
    const species = (idx.owned || []).length;
    const pool = (idx.cards || []).length;
    return {
      species, copies, gold, slugged,
      matchRate: species ? Math.round(slugged / species * 100) : 0,
      pool, poolShare: pool ? Math.round(species / pool * 100) : 0,
      byFaction, byRarity
    };
  }

  // ---- 客户端内存导出（UE4SS 写出的 LibraryCard TSV）----
  // 归一化卡 ID：card_unit_welsh_guards / welsh_guards / card_event_orp_orzel 都收敛到同一 key。
  function keyOf(s) {
    var t = String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    return t.replace(/^card(unit|event|location|order|hq|concept)/, '');
  }

  function parseLibraryTsv(text) {
    var lines = String(text || '').split(/\r?\n/);
    var head = null, rows = [];
    for (var i = 0; i < lines.length; i++) {
      var ln = lines[i];
      if (!ln || !ln.trim()) continue;
      var cells = ln.split('\t');
      if (!head) {
        head = cells.map(function (c) { return c.trim().toLowerCase(); });
        if (head.indexOf('card_type') < 0) return { error: 'missing card_type column', header: head, rows: [] };
        continue;
      }
      var o = {};
      for (var j = 0; j < head.length; j++) o[head[j]] = cells[j] == null ? '' : cells[j].trim();
      if (!o.card_type) continue;
      var normal = parseInt(o.count || '0', 10) || 0;
      var gold = parseInt(o.gold_card_count || '0', 10) || 0;
      rows.push({
        cardType: o.card_type, deckId: parseInt(o.deck_id || '-1', 10) || -1,
        normal: normal, gold: gold, total: normal + gold,
        wanted: parseInt(o.wanted_card_count || '0', 10) || 0,
        crafted: parseInt(o.recently_crafted_count || '0', 10) || 0
      });
    }
    return { header: head, rows: rows };
  }

  // 把导出行补上卡面元数据（中文名/阵营/稀有度/费用），匹配不到则保留原始 ID。
  function ownedFromRows(rows, cards) {
    var byKey = new Map();
    (cards || []).forEach(function (c) {
      var k = keyOf(c.slug || c.id);
      if (k && !byKey.has(k)) byKey.set(k, c);
      if (c.importId) { var k2 = keyOf(c.importId); if (k2 && !byKey.has(k2)) byKey.set(k2, c); }
    });
    var matched = 0, unmatched = [];
    var out = (rows || []).map(function (r) {
      var card = byKey.get(keyOf(r.cardType)) || null;
      if (card) matched++; else unmatched.push(r.cardType);
      return {
        cardType: r.cardType,
        titleZh: card ? card.titleZh : '', titleEn: card ? card.titleEn : '',
        faction: card ? card.faction : '', rarity: card ? card.rarity : '',
        kredits: card ? card.kredits : null, attack: card ? card.attack : null, defense: card ? card.defense : null,
        set: card ? card.set : '', normal: r.normal, gold: r.gold, total: r.total,
        match: card ? 'key' : 'none'
      };
    });
    return { rows: out, matched: matched, unmatched: unmatched };
  }

  return {
    FACTIONS, TYPES, RARITIES, norm, tight, keyOf,
    buildIndex, lookupCard, lookupById, ownedOf,
    parseDeckText, analyze, factionOfDeck, computeMeta,
    gapPlan, deckReadiness, ownedStats, craftImpact,
    parseLibraryTsv, ownedFromRows
  };
});
