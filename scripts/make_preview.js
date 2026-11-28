const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => JSON.parse(fs.readFileSync(path.join(root, 'app', 'data', f), 'utf8'));
const KH = require('../src/core.js');
const cards = read('cards.json');
const owned = read('owned.json');
const decks = read('decks.json');
const idx = KH.buildIndex(cards, owned);
const meta = KH.computeMeta(decks, idx);
const payload = { cards: cards, owned: owned, decks: decks, meta: meta, apiPort: 47821, ownedSource: 'bundled' };

// 完全内联：CSS 与两个脚本直接写进 HTML，产物不依赖任何外部文件（可直接放 GitHub Pages / 双击打开）
const esc = (s, tag) => String(s).replace(new RegExp('</' + tag, 'gi'), '<\\/' + tag);
const css = fs.readFileSync(path.join(root, 'src', 'renderer', 'styles.css'), 'utf8');
const coreJs = fs.readFileSync(path.join(root, 'src', 'core.js'), 'utf8');
const appJs = fs.readFileSync(path.join(root, 'src', 'renderer', 'app.js'), 'utf8');

let html = fs.readFileSync(path.join(root, 'src', 'renderer', 'index.html'), 'utf8');
html = html.replace(/<meta\s+http-equiv="Content-Security-Policy"[^>]*>/, '');
html = html.replace(/<link[^>]*href="styles\.css"[^>]*>/, () => '<style>\n' + esc(css, 'style') + '\n</style>');
html = html.replace('<script src="../core.js"></script>', () => '<script>window.__KH_DATA__ = ' + JSON.stringify(payload) + ';</script>\n<script>\n' + esc(coreJs, 'script') + '\n</script>');
html = html.replace('<script src="app.js"></script>', () => '<script>\n' + esc(appJs, 'script') + '\n</script>');

const outRel = process.argv[2] || 'preview.html';
const outPath = path.join(root, outRel);
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html, 'utf8');
console.log(outRel + ' bytes=' + html.length + ' external_refs=' + (html.match(/<(script|link)[^>]*(src|href)="/g) || []).length);
