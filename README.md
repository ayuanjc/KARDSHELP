# KARDSHELP

[![ci](https://github.com/ayuanjc/KARDSHELP/actions/workflows/ci.yml/badge.svg)](https://github.com/ayuanjc/KARDSHELP/actions/workflows/ci.yml) [![demo](https://img.shields.io/badge/demo-live%20%E5%9C%A8%E7%BA%BF-brightgreen?logo=githubpages&logoColor=white)](https://ayuanjc.github.io/KARDSHELP/) [![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE) [![electron](https://img.shields.io/badge/electron-33-47848f?logo=electron&logoColor=white)](package.json)

**Deck gap checker & ladder meta companion for KARDS — offline, local-first.**
KARDS 卡组缺卡检查 + 天梯环境助手，完全本地运行。

粘贴游戏里 Copy Deck 的文本，立刻看到缺哪几张卡、够不够组、还差多少；附带收藏浏览、参考卡组库环境统计，以及给本地 agent 调用的 HTTP API。

**在线体验 / Live demo**（浏览器直接打开，无需安装）：https://ayuanjc.github.io/KARDSHELP/ — 网页版内联了卡池与参考卡组，不读游戏内存；一键读取真实收藏请用桌面版（`npm install && npm start`）。

---

## 中文

### 它解决什么

从主播/赛事抄一套卡组，粘进游戏才发现有几张卡自己没有，只能一张张对着收藏找。KARDSHELP 把这件事变成一次粘贴：

- **缺卡检查**：粘 `4x (1K) 帝国敕令` 这种客户端导出文本，直接列出缺卡、缺张数、完成度百分比、按阵营/稀有度聚合的缺口。
- **合成优先级**：检查结果下面直接排「最该先合成」——把你这套的缺口 × 卡组库出场率交叉加权，告诉你哪张卡先合最划算；缺卡清单可一键复制成游戏同款文本。
- **卡组可行度**：卡组库每套卡组按你的收藏算出「可组 87% / 缺 5 张」，按可行度排序，一眼挑出今天能直接开打的套牌。
- **合成计划**：把卡组库 21 套的缺口汇总成一张表——补哪张卡能同时救活最多套（在几套 / 总缺 / 优先分），支持按阵营筛选、只看能凑齐整套的卡。
- **收藏浏览**：按阵营/类型/稀有度/费用筛选你的 562 种收藏、1351 张卡（含 101 张金卡），一眼看出哪些卡有金卡版本；顶部显示与官方卡表的对齐率（96%）。
- **环境参考**：对卡组库做真实统计——阵营分布、单卡出场率、费用曲线。数据来源与抓取日期写进界面，不是拍脑袋的胜率。
- **一键读取**：不手抄、不导表格——按钮直接读客户端内存里的真实收藏（UE4SS 模组导出 → 自动对齐卡表）。
- **深色模式**：侧栏底部「主题」按钮在 跟随系统 / 浅色 / 深色 间循环，选择记在本地；默认跟随系统外观。
- **AI 接口**：内置 HTTP API（默认 `127.0.0.1:47821`），本地 agent 可直接查卡池、收藏、卡组、环境统计、算缺卡。

### 快速开始

```bash
npm install            # 若 electron 二进制下载慢：ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
npm start              # 启动桌面应用
npm run dev            # 带 DevTools + 调试日志 (app.log)
```

不需要 Electron 的 UI 预览方式：

```bash
node scripts/make_preview.js     # 生成 preview.html（数据内联，单文件）
```

然后浏览器打开 `preview.html`，UI 与桌面版一致，只是导入收藏按钮在预览模式下不写盘。

### 一键读取我的收藏

界面里「我的收藏 → 一键读取我的收藏」直接读游戏内存，不用手抄、不用导表格：

1. 装一次 UE4SS v4.0.0 模组：把 [`ue4ss-mod/KARDS_Export`](ue4ss-mod) 拷到 `.../Win64/ue4ss/Mods/`，在 `mods.txt` 里加一行 `KARDS_Export : 1`（[详细步骤](ue4ss-mod/README.md)）。
2. 用 Steam 启动游戏（`steam://rungameid/544810`），进一次「收藏」界面；模组会在 20 秒内写出 `ue4ss/Mods/KARDS_Export/Output/kards_collection.tsv`，游戏里按 `F7` 也能手动导出。
3. 点按钮：自动定位 KARDS 安装目录（`KH_KARDS_DIR` 可覆盖）→ 扫 `ue4ss/Mods/*/Output/*.tsv` 取最新的可解析文件 → 按卡 ID 对齐卡表 → 写入用户数据目录的 `collection.json`。

行为细节：10 分钟内导出的文件直接导入；文件过旧时应用会用 `steam://rungameid/544810` 拉起游戏，并每 2 秒轮询、最多等 3 分钟拿新导出。导出字段就是客户端 `LibraryCard` 结构：`deck_id / card_type / count / gold_card_count / wanted_card_count / recently_crafted_count`。全程离线：不登录账号、不发网络请求、不改游戏数据。

### 收藏数据怎么来的

KARDS 把收藏存在服务端，客户端内存里有完整的 `LibraryCard` 结构。本项目用 UE4SS（v4.0.0）注入客户端、遍历 `CardLibrary.filteredCardsOrdered` 导出，再与官方卡表按 ID 对齐：

1. `scripts/make_cards.py` — 从 kards.com 官方 GraphQL（`herokuapi.kards.com/graphql`）抓 1646 张卡的中英文名/阵营/类型/稀有度/费用/攻防。
2. `scripts/make_owned.py` — 把客户端导出的收藏（`kards_collection_zh.xlsx`）对齐到官网卡表：先用 `join_result.json` 的 `card_type → api slug` 映射，再按归一化 ID 与中英文卡名兜底，产出带 `slug` 的 `app/data/owned.json`（562 种里 542 种对齐成功，96%）。
3. `scripts/make_decks.py` — 把 `decks.kards.com` 抓到的参考卡组（Top this Week / Top this Month）转成 `app/data/decks.json`。

想用自己的收藏：应用里点「导入收藏」贴 CSV/Excel 行（列名支持 中文名/英文名/阵营/稀有度/费用/普通数量/金卡数量），会写到用户数据目录 `collection.json`，不改动仓库文件；「恢复内置」可回滚。

### 内置数据（2026-11-28）

| 数据 | 数量 | 来源 |
| --- | --- | --- |
| 卡池 | 1646 张 | kards.com GraphQL |
| 我的收藏 | 562 种 / 1351 张（101 金卡） | 客户端内存导出 |
| 参考卡组 | 21 套 | decks.kards.com Top this Week + Month |

### 目录

```
src/main.js              主进程：窗口、IPC、本地 API
src/preload.js           contextBridge 暴露 kh.*
src/core.js              纯函数核心：解析/匹配/统计（浏览器与 Node 共用）
src/node/reader.js       安装目录探测 + 导出扫描（可脱离 Electron 单测）
src/renderer/            界面（index.html / styles.css / app.js，无框架）
app/data/                cards.json / owned.json / decks.json
ue4ss-mod/KARDS_Export/  UE4SS 模组：把内存里的收藏导出成 TSV
scripts/                 make_cards.py · make_owned.py · make_decks.py · selftest.js · make_preview.js
preview.html             单文件浏览器预览（由 make_preview.js 生成）
```

### HTTP API（给 agent 用）

```bash
curl -s 127.0.0.1:47821/api/health
curl -s "127.0.0.1:47821/api/cards?q=威尔士"
curl -s 127.0.0.1:47821/api/collection
curl -s "127.0.0.1:47821/api/decks?faction=Britain"
curl -s 127.0.0.1:47821/api/meta
curl -s -X POST 127.0.0.1:47821/api/parse -H 'content-type: application/json' \
     -d '{"text":"4x (1K) 帝国敕令"}'
```

| 端点 | 说明 |
| --- | --- |
| `GET /api/health` | 版本、端口、数据量 |
| `GET /api/cards?q=&limit=` | 卡池检索（中/英/slug） |
| `GET /api/collection` | 我的收藏（含普通/金卡数量） |
| `GET /api/decks?faction=` | 参考卡组库 |
| `GET /api/meta` | 阵营分布、单卡出场率、费用曲线 |
| `GET /api/readiness` | 卡组库每套按你的收藏算出的可行度与缺口明细 |
| `GET /api/plan?limit=` | 合成计划：覆盖卡组数、总缺张、优先分、可解锁套数 |
| `POST /api/parse` | 卡组文本 → 缺卡分析（`/api/gaps` 同义） |

端口从 47821 开始，被占用时自动 +1（上限 47841）。

### 自测

```bash
node scripts/selftest.js
# cards=1646 owned=562 decks=21
# deck=RATE MY DECK | BRITAIN (32) ANZAC (7)
# need=39 have=17 missing=22 completeness=44%
# ownedStats: species=562 copies=1351 gold=101 slug=542 对齐=96%
# readiness: avg=56% best=MONEY RUSH 87% worst=LAZY RED SOUP 36%
# craftImpact: 缺口卡种=187 可解锁卡=0

node scripts/ci-smoke.js      # GitHub Actions 跑的冒烟测试：不依赖游戏与 Electron
                              # 断言：收藏对齐率 ≥90%、可行度区间、合成收益排序、gapPlan 只含缺卡
npm run preview               # 生成单文件 docs/index.html（内联 CSS/JS，可直接部署）
```

### 已知限制

- **环境统计不是官方数据**：21 套社区热门卡组只说明「被抄得多」，不等于胜率；界面标注了样本量与抓取日期。
- **卡名匹配**：收藏按 `card_type → api slug` 优先对齐官网卡表，名字兜底；562 种里 20 种对不上（15 张官网卡表暂未收录的卡 + 5 张地点卡），统计缺口时按未拥有处理。
- **一键读取依赖 UE4SS**：首次要装模组并重启游戏；模组只读内存、只写本地 TSV。
- **Electron 窗口**：CE 环境（无交互桌面）里启动 GUI 进程会失败，逻辑层请用 `scripts/selftest.js` 与 `preview.html` 验证。

---

## English

### What it does

KARDSHELP turns "copy a decklist → find out you own 17 of 39 cards" into one paste.

- **Gap check** — paste the client's *Copy Deck* text (`4x (1K) Imperial Decree`); get missing cards, missing copies, completion %, plus gaps grouped by nation and rarity.
- **Craft priority** — the gap list is ranked by cross-referencing missing cards against deck-library play rate, so the first craft is the one that shows up everywhere; the gap list copies back as client-format text.
- **Deck readiness** — every library deck is scored against your collection (playable 87% / missing 5) and sorted by readiness, so you can pick something you can actually queue.
- **Craft plan** — the gaps of all 21 decks folded into one table: which single card unlocks the most decks (decks hit / copies short / priority score), filterable by nation.
- **Collection browser** — 562 unique cards / 1351 copies (101 gold) with nation, type, rarity and cost filters, plus a 96% catalogue-alignment figure.
- **Meta reference** — real statistics over a deck library: nation share, card play rate, cost curve, with source and capture date shown in-app.
- **One-click collection read** — instead of typing cards in, the button pulls the live collection from client memory (UE4SS mod dump, auto-joined to the catalogue).
- **Dark mode** — the theme button in the sidebar cycles system / light / dark and remembers your choice in localStorage.
- **Agent API** — a local HTTP API (default `127.0.0.1:47821`) exposing cards, collection, decks, meta stats and deck-gap analysis.

### Quick start

```bash
npm install
npm start          # desktop app
npm run dev        # + DevTools and debug log (app.log)
node scripts/make_preview.js   # single-file browser preview, no Electron needed
```

### Read your real collection in one click

The **My collection → Read my collection** button pulls the live collection straight out of client memory — no manual entry, no spreadsheet:

1. Install the UE4SS v4.0.0 mod once: copy [`ue4ss-mod/KARDS_Export`](ue4ss-mod) into `.../Win64/ue4ss/Mods/` and add `KARDS_Export : 1` to `mods.txt` ([steps](ue4ss-mod/README.md)).
2. Launch through Steam (`steam://rungameid/544810`) and open the in-game Collection screen once; the mod writes `ue4ss/Mods/KARDS_Export/Output/kards_collection.tsv` within ~20 seconds (`F7` exports manually).
3. Hit the button: the app locates the install (`KH_KARDS_DIR` overrides), picks the newest parseable `ue4ss/Mods/*/Output/*.tsv`, joins it against the catalogue by card ID, and stores it as `collection.json` in the user-data dir.

A dump younger than 10 minutes imports instantly; otherwise the app can launch `steam://rungameid/544810` and poll every 2s for up to 3 minutes for a fresh export. The dumped fields are exactly the client's `LibraryCard` struct (`deck_id`, `card_type`, `count`, `gold_card_count`, `wanted_card_count`, `recently_crafted_count`). Fully offline: no login, no network calls, no game data touched.

### Data pipeline

The collection lives server-side; the client keeps the full `LibraryCard` array in memory. This project dumps it through UE4SS (v4.0.0) — walking `CardLibrary.filteredCardsOrdered` — and joins it against the official card catalogue:

1. `scripts/make_cards.py` — 1646 cards (zh/en name, nation, type, rarity, cost, attack, defense) from `herokuapi.kards.com/graphql`.
2. `scripts/make_owned.py` — aligns the client dump (`kards_collection_zh.xlsx`) to the official catalogue: `card_type -> api slug` from `join_result.json` first, then normalized-ID and zh/en title fallbacks -> `app/data/owned.json` with a slug per row (542 of 562 resolved, 96%).
3. `scripts/make_decks.py` — reference decks scraped from `decks.kards.com` → `app/data/decks.json`.

Import your own collection in-app (CSV/Excel rows with Chinese or English column names). It is written to the Electron user-data dir as `collection.json`, so the repo stays clean; "reset" restores the bundled snapshot.

### Bundled snapshot (2026-11-28)

| Dataset | Size | Source |
| --- | --- | --- |
| Card pool | 1646 | kards.com GraphQL |
| My collection | 562 unique / 1351 copies (101 gold) | client memory dump |
| Reference decks | 21 | decks.kards.com Top this Week + Month |

### API

Same endpoints as above (`/api/health`, `/api/cards`, `/api/collection`, `/api/decks`, `/api/meta`, `/api/readiness`, `/api/plan?limit=`, `/api/parse`). Port starts at 47821 and walks up to 47841 when taken.

```bash
curl -s -X POST 127.0.0.1:47821/api/parse -H 'content-type: application/json' \
     -d '{"text":"4x (1K) Imperial Decree"}'
```

### Limitations

- **Meta numbers are sample statistics, not official win rates.** 21 popular decks tell you what people copy, nothing more; the UI shows sample size and capture date.
- **Name matching** prefers the `card_type -> api slug` join, then falls back to card titles; 20 of 562 owned rows stay unresolved (15 cards the public catalogue does not carry yet, 5 location cards) and count as not owned.
- **One-click reading needs UE4SS**: install the mod once and restart the game; it only reads memory and writes a local TSV.
- **Headless environments** can't open an Electron GUI; verify logic with `node scripts/selftest.js` and UI with `preview.html`.

### License

MIT © 2026 ayuanjc — see [LICENSE](LICENSE).
