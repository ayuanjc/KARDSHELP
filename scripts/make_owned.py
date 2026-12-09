
import json, sys, re
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
from openpyxl import load_workbook
base = "C:/Users/ayuan/IDEProjects/a01/KARDSHELP/"
tool = "C:/Users/ayuan/IDEProjects/a01/kards-tool/output/"
wb = load_workbook(tool + "kards_collection_zh.xlsx", data_only=True)
print("sheets", wb.sheetnames)
ws = wb[wb.sheetnames[0]]
hdr = [c.value for c in ws[1]]
print("hdr", hdr)

# --- 卡池索引：把游戏内 card_type 对齐到官网 api slug ---
raw = json.load(open(tool + "cards_full.json", encoding="utf-8"))["cards"]
card_meta = {}
by_key, by_en, by_zh = {}, {}, {}
for slug, j in raw.items():
    tt = j.get("title") or {}
    en = (tt.get("en-EN") or "").strip()
    zh = (tt.get("zh-Hans") or "").strip()
    card_meta[slug] = {"titleEn": en, "titleZh": zh, "set": j.get("set"),
                       "faction": j.get("faction"), "rarity": j.get("rarity"),
                       "kredits": j.get("kredits")}
def key_of(s):
    t = re.sub(r"[^a-z0-9]", "", str(s or "").lower())
    return re.sub(r"^card(unit|event|location|order|hq|concept)", "", t)

by_key, by_en, by_zh = {}, {}, {}
for slug, j in raw.items():
    tt = j.get("title") or {}
    en = (tt.get("en-EN") or "").strip()
    zh = (tt.get("zh-Hans") or "").strip()
    by_key.setdefault(key_of(slug), slug)
    if en: by_en.setdefault(en.upper(), slug)
    if zh: by_zh.setdefault(zh, slug)

join = json.load(open(tool + "join_result.json", encoding="utf-8"))
slug_of = {m["card_type"]: m["api"] for m in join.get("matched", [])}
slug_set = set(raw.keys())

def resolve(ct, zh, en):
    s = slug_of.get(ct)
    if s and s in slug_set: return s, "join"
    s = by_key.get(key_of(ct))
    if s: return s, "key"
    if zh:
        s = by_zh.get(re.sub(r"^\?+", "", zh).strip())
        if s: return s, "zh"
    if en:
        s = by_en.get(en.strip().upper())
        if s: return s, "en"
    return None, None

rows = []
for r in ws.iter_rows(min_row=2, values_only=True):
    d = dict(zip(hdr, r))
    if not d.get("card_type"): continue
    ct = d.get("card_type")
    title_zh = (d.get("中文名") or d.get("名称") or "").strip()
    title_en = (d.get("英文名") or "").strip()
    slug, via = resolve(ct, title_zh, title_en)
    meta = card_meta.get(slug) or {}
    rows.append({
        "cardType": ct,
        "slug": slug,
        "via": via,
        "titleZh": re.sub(r"^\?+", "", title_zh).strip(),
        "titleEn": title_en,
        "faction": d.get("阵营") or "",
        "rarity": d.get("稀有度") or "",
        "kredits": d.get("费用") if d.get("费用") is not None else meta.get("kredits"),
        "attack": d.get("攻击"), "defense": d.get("防御"),
        "set": d.get("卡包") or "",
        "normal": int(d.get("普通数量") or 0),
        "gold": int(d.get("金卡数量") or 0),
        "total": int(d.get("合计") or 0),
        "match": d.get("匹配") or "",
        "apiTitleZh": meta.get("titleZh") or "",
        "apiTitleEn": meta.get("titleEn") or "",
    })

json.dump(rows, open(base + "app/data/owned.json", "w", encoding="utf-8"), ensure_ascii=False)
via_count = {}
for r in rows: via_count[r["via"] or "none"] = via_count.get(r["via"] or "none", 0) + 1
print("owned", len(rows), "totalCopies", sum(r["total"] for r in rows), "slugs", sum(1 for r in rows if r["slug"]))
print("via", via_count)
print("unresolved", [r["cardType"] for r in rows if not r["slug"]])
print("sample", json.dumps(rows[0], ensure_ascii=False)[:280])
