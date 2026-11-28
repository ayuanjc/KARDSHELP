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
