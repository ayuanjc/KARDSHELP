
import json, os, sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
base = "C:/Users/ayuan/IDEProjects/a01/KARDSHELP/"
raw = json.load(open("C:/Users/ayuan/IDEProjects/a01/kards-tool/output/cards_full.json", encoding="utf-8"))
cards = raw["cards"]
out = []
for slug, j in cards.items():
    tt = j.get("title") or {}
    tx = j.get("text") or {}
    out.append({
        "slug": slug, "id": j.get("id") or slug,
        "importId": j.get("import_id") if j.get("import_id") is not None else j.get("_importId"),
        "set": j.get("set"), "faction": j.get("faction"), "type": j.get("type"),
        "rarity": j.get("rarity"), "kredits": j.get("kredits"),
        "attack": j.get("attack"), "defense": j.get("defense"),
        "reserved": bool(j.get("reserved") or j.get("_reserved")),
        "titleEn": (tt.get("en-EN") or "").strip(),
        "titleZh": (tt.get("zh-Hans") or "").strip(),
        "textZh": (tx.get("zh-Hans") or "").strip()[:500],
        "textEn": (tx.get("en-EN") or "").strip()[:500],
        "image": j.get("image"),
    })
os.makedirs(base + "app/data", exist_ok=True)
json.dump(out, open(base + "app/data/cards.json", "w", encoding="utf-8"), ensure_ascii=False)
print("cards", len(out), "noImport", sum(1 for c in out if c["importId"] is None), "noZh", sum(1 for c in out if not c["titleZh"]))
byTitle = {}
for c in out:
    if c["titleEn"]: byTitle.setdefault(c["titleEn"].upper(), c["slug"])
print("titles", len(byTitle))
print("importId sample", [(c["importId"], c["titleEn"], c["image"]) for c in out[:3]])
