
import json, re, sys, os
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
base = "C:/Users/ayuan/IDEProjects/a01/KARDSHELP/"
cards = json.load(open(base + "app/data/cards.json", encoding="utf-8"))
byTitle = {}
for c in cards:
    if c["titleEn"]:
        byTitle[c["titleEn"].upper().strip()] = c
def norm(s):
    s = s.upper().replace("’", "'").replace("&", "AND")
    s = re.sub(r"[^A-Z0-9' ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()
byNorm = {}
for c in cards:
    if c["titleEn"]: byNorm.setdefault(norm(c["titleEn"]), c)

raws = []
for f in ["data/decks_raw_batch1.json", "data/decks_raw_month.json"]:
    p = base + f
    if os.path.exists(p):
        d = json.load(open(p, encoding="utf-8"))
        raws.extend(d if isinstance(d, list) else [])
print("raw rows", len(raws))
decks = []
miss = {}
for r in raws:
    url = r.get("url") or ""
    m = re.search(r"/decks/(\d+)-([a-z0-9-]+)", url)
    if not m: continue
    did = m.group(1)
    if any(d["id"] == did for d in decks): continue
    title = (r.get("title") or "").split("/10 ")[-1] if r.get("title") else ""
    author = ""
    cells = r.get("cells") or []
    if len(cells) > 1:
        parts = cells[1].split("/10 ")
        if len(parts) == 2: title, author = parts[0], parts[1]
        else: title = cells[1]
    nations = cells[4] if len(cells) > 4 else ""
    rating = cells[6] if len(cells) > 6 else ""
    views = cells[7] if len(cells) > 7 else ""
    updated = cells[-1] if cells else ""
    cardsM = []
    total = 0
    for cm in r.get("cards") or []:
        nm = re.sub(r"\s+", " ", (cm.get("raw") or "")).strip()
        cnt = (cm.get("n") or "").replace("x", "").strip()
        try: cnt = int(cnt)
        except: cnt = 0
        if not nm: continue
        hit = byTitle.get(nm.upper()) or byNorm.get(norm(nm))
        if not hit:
            miss[nm] = miss.get(nm, 0) + 1
        total += cnt
        cardsM.append({"name": nm, "count": cnt, "slug": hit["slug"] if hit else None,
                       "titleZh": hit["titleZh"] if hit else None,
                       "faction": hit["faction"] if hit else None,
                       "kredits": hit["kredits"] if hit else None})
    decks.append({"id": did, "slug": m.group(2), "url": url, "title": title.strip(), "author": author,
                  "nations": nations, "rating": rating, "views": views, "updated": updated,
                  "ver": r.get("ver") or "", "cardTotal": total, "cards": cardsM})
json.dump(decks, open(base + "app/data/decks.json", "w", encoding="utf-8"), ensure_ascii=False, indent=0)
matched = sum(1 for d in decks for c in d["cards"] if c["slug"])
allc = sum(len(d["cards"]) for d in decks)
print("decks", len(decks), "cardEntries", allc, "matched", matched, "missUnique", len(miss))
print("sampleDeck", json.dumps(decks[0], ensure_ascii=False)[:400])
print("missTop", sorted(miss.items(), key=lambda x: -x[1])[:8])
