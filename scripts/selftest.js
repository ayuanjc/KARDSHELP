const path = require('node:path');
const fs = require('node:fs');
const KH = require('../src/core.js');
const dir = path.join(__dirname, '..', 'app', 'data');
const cards = JSON.parse(fs.readFileSync(path.join(dir, 'cards.json'), 'utf8'));
const owned = JSON.parse(fs.readFileSync(path.join(dir, 'owned.json'), 'utf8'));
const decks = JSON.parse(fs.readFileSync(path.join(dir, 'decks.json'), 'utf8'));
const idx = KH.buildIndex(cards, owned);
console.log('cards=' + cards.length + ' owned=' + owned.length + ' decks=' + decks.length);
const sample = decks[0];
const text = sample.cards.map(c => c.count + 'x (' + (c.kredits == null ? 9 : c.kredits) + 'K) ' + c.name).join('\n');
const res = KH.analyze(text, idx);
console.log('deck=' + sample.title + ' | ' + sample.nations);
console.log('need=' + res.stats.totalNeed + ' have=' + res.stats.totalHave + ' missing=' + res.stats.totalMissing + ' completeness=' + res.stats.completeness + '% craftable=' + res.stats.craftable);
console.log('notFound=' + res.notFound.length + ' rows=' + res.rows.length);
console.log('top gaps: ' + res.rows.filter(r => r.missing > 0).slice(0, 5).map(r => (r.titleZh || r.name) + 'x' + r.missing).join(', '));
const m = KH.computeMeta(decks, idx);
console.log('meta decks=' + m.deckCount + ' factions=' + m.factions.slice(0, 4).map(f => f.zh + ':' + f.share + '%').join(' ') );
console.log('topCards=' + m.topCards.slice(0, 5).map(c => c.titleZh + ' ' + c.share + '%').join(' | '));
console.log('curve=' + m.curve.map(c => c.cost + 'K:' + c.copies).join(' '));
console.log('parse 中文卡名: ' + JSON.stringify(KH.parseDeckText('4x (1K) 帝国敕令\n1x (2K) 威尔士卫队').entries));
// ---- UE4SS 导出 TSV 的解析与对齐（本机有导出文件时实测） ----
const dumpCandidates = [
  process.env.KH_KARDS_DIR ? path.join(process.env.KH_KARDS_DIR, 'ue4ss/Mods/KARDS_Export/Output/kards_collection.tsv') : null,
  'E:/SteamLibrary/steamapps/common/KARDS/KARDS/Binaries/Win64/ue4ss/Mods/KARDS_Export/Output/kards_collection.tsv',
  'E:/SteamLibrary/steamapps/common/KARDS/KARDS/Binaries/Win64/ue4ss/Mods/KARDS_Dump/Output/cards_filtered.tsv'
].filter(Boolean);
const dump = dumpCandidates.find(p => { try { return fs.existsSync(p) && fs.statSync(p).size > 100; } catch (e) { return false; } });
if (dump) {
  const parsed = KH.parseLibraryTsv(fs.readFileSync(dump, 'utf8'));
  const joined = KH.ownedFromRows(parsed.rows, cards);
  console.log('tsv=' + path.basename(dump) + ' rows=' + parsed.rows.length + ' matched=' + joined.matched + ' unmatched=' + joined.unmatched.length);
  const first = joined.rows.find(r => r.match === 'key');
  console.log('tsv sample: ' + (first ? first.cardType + ' -> ' + first.titleZh + '/' + first.faction + '/' + first.kredits + 'K x' + first.total : 'none'));
  if (!parsed.rows.length) { console.error('FAIL: tsv parsed 0 rows'); process.exitCode = 1; }
  if (joined.matched < parsed.rows.length * 0.5) { console.error('FAIL: matched below 50%'); process.exitCode = 1; }
} else {
  console.log('tsv: 本机没有导出文件（跳过实测）');
}
