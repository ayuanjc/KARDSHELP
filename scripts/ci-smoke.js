// CI smoke test: 不依赖游戏与 Electron，验证纯逻辑层与内置数据完整性。
const KH = require('../src/core.js');
const cards = require('../app/data/cards.json');
const owned = require('../app/data/owned.json');
const decks = require('../app/data/decks.json');

if (!cards.length) throw new Error('cards.json empty');
if (!owned.length) throw new Error('owned.json empty');
if (!decks.length) throw new Error('decks.json empty');

const idx = KH.buildIndex(cards, owned);
const meta = KH.computeMeta(decks, idx);
if (!meta.deckCount) throw new Error('computeMeta returned no decks');

const deck = decks[0];
const build = (nameKey) => deck.cards.map(c => c.count + 'x (' + c.kredits + 'K) ' + c[nameKey]).join('\n');

const r = KH.analyze(build('titleZh'), idx);
const s = r.stats || {};
if (!s.totalNeed) throw new Error('analyze() stats has no totalNeed: ' + Object.keys(s).join(','));

const rEn = KH.analyze(build('name'), idx);
if (!(rEn.stats || {}).totalNeed) throw new Error('English deck parse failed');

console.log('cards=' + cards.length + ' owned=' + owned.length + ' decks=' + decks.length);
console.log('deck=' + deck.title + ' need=' + s.totalNeed + ' have=' + s.totalHave + ' missing=' + s.totalMissing + ' completeness=' + s.completeness + '%');
console.log('en parse: need=' + rEn.stats.totalNeed + ' notFound=' + rEn.notFound.length);
console.log('meta: decks=' + meta.deckCount + ' factions=' + Object.keys(meta.factions || {}).length + ' topCards=' + (meta.topCards || []).length);

// ---- 数据对齐与派生分析（收藏对齐 / 可行度 / 合成收益） ----
function assert(ok, msg) { if (!ok) throw new Error(msg); }

const st = KH.ownedStats(idx);
assert(st.species === owned.length, 'ownedStats.species 与 owned 数量不符');
assert(st.copies > 0 && st.gold >= 0, 'ownedStats 张数异常');
assert(st.matchRate >= 90, 'owned 对齐官方卡表比例过低: ' + st.matchRate + '%');
console.log('ownedStats: species=' + st.species + ' copies=' + st.copies + ' gold=' + st.gold + ' 对齐=' + st.matchRate + '%');

const rd = KH.deckReadiness(decks, idx);
assert(rd.length === decks.length, 'deckReadiness 与卡组数不符');
assert(rd.every(d => d.completeness >= 0 && d.completeness <= 100), 'deckReadiness 百分比越界');
const rdAvg = Math.round(rd.reduce((a, d) => a + d.completeness, 0) / rd.length);
console.log('readiness: avg=' + rdAvg + '% best=' + Math.max.apply(null, rd.map(d => d.completeness)) + '%');

const ci = KH.craftImpact(decks, idx, { limit: 10 });
assert(ci.deckCount === decks.length, 'craftImpact.deckCount 不符');
assert(ci.totalCards > 0, 'craftImpact 没有缺口卡');
assert(ci.items.length > 0 && ci.items[0].decks >= 1, 'craftImpact 排序异常');
console.log('craftImpact: 缺口卡种=' + ci.totalCards + ' top=' + ci.items.slice(0, 3).map(e => (e.titleZh || e.slug) + 'x' + e.decks).join(', '));

const gp = KH.gapPlan(r, meta, { limit: 5 });
assert(gp.items.length > 0, 'gapPlan 没有结果');
assert(gp.items.every(x => x.missing > 0), 'gapPlan 混入了不缺的卡');
assert(gp.items[0].score >= gp.items[gp.items.length - 1].score, 'gapPlan 未按分数降序');
console.log('gapPlan: hot=' + gp.hot + '/' + gp.total + ' top=' + gp.items.slice(0, 3).map(e => (e.titleZh || e.slug) + '(缺' + e.missing + '/' + e.share + '%)').join(', '));
