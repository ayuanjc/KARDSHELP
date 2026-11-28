
import json, sys, os
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
from openpyxl import load_workbook
base = "C:/Users/ayuan/IDEProjects/a01/KARDSHELP/"
wb = load_workbook("C:/Users/ayuan/IDEProjects/a01/kards-tool/output/kards_collection_zh.xlsx", data_only=True)
print("sheets", wb.sheetnames)
ws = wb[wb.sheetnames[0]]
hdr = [c.value for c in ws[1]]
print("hdr", hdr)
rows = []
for r in ws.iter_rows(min_row=2, values_only=True):
    d = dict(zip(hdr, r))
    if not d.get("card_type"): continue
    rows.append({
        "cardType": d.get("card_type"),
        "titleZh": d.get("中文名") or d.get("名称") or "",
        "titleEn": d.get("英文名") or "",
        "faction": d.get("阵营") or "",
        "rarity": d.get("稀有度") or "",
        "kredits": d.get("费用"),
        "attack": d.get("攻击"), "defense": d.get("防御"),
        "set": d.get("卡包") or "",
        "normal": int(d.get("普通数量") or 0),
        "gold": int(d.get("金卡数量") or 0),
        "total": int(d.get("合计") or 0),
        "match": d.get("匹配") or "",
    })
json.dump(rows, open(base + "app/data/owned.json", "w", encoding="utf-8"), ensure_ascii=False)
print("owned", len(rows), "totalCopies", sum(r["total"] for r in rows))
print("sample", json.dumps(rows[0], ensure_ascii=False)[:300])
