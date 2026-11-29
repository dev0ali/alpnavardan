#!/usr/bin/env python3
"""Split the Phase 2 shortlist into verification batches for subagents."""
import json
import os

SHORT = "/home/z/my-project/scripts/phase2_shortlist.json"
GEO = "/home/z/my-project/scripts/phase2_geo.json"
OUTDIR = "/home/z/my-project/scripts"
BATCH = 23
NON_IRAN = {"اربیل", "حکاری", "کهگیلویه و بویر احمد"}
IR = {
    "تهران", "البرز", "مازندران", "گیلان", "اردبیل", "آذربایجان شرقی", "آذربایجان غربی",
    "زنجان", "قزوین", "همدان", "کردستان", "کرمانشاه", "ایلام", "لرستان",
    "چهارمحال و بختیاری", "کهگیلویه و بویراحمد", "فارس", "بوشهر", "هرمزگان", "کرمان",
    "یزد", "اصفهان", "مرکزی", "قم", "سمنان", "گلستان", "خراسان شمالی",
    "خراسان رضوی", "خراسان جنوبی", "سیستان و بلوچستان", "خوزستان",
}


def main():
    peaks = json.load(open(SHORT, encoding="utf-8"))
    geo = json.load(open(GEO, encoding="utf-8"))
    rows = []
    for p in peaks:
        prov = geo.get(str(p["id"]), {}).get("province", "").replace("کهگیلویه و بویر احمد", "کهگیلویه و بویراحمد").strip()
        if prov not in IR:
            continue
        rows.append({
            "id": p["id"], "name": p["name"], "ele": int(p["ele"]),
            "lat": round(p["lat"], 6), "lng": round(p["lng"], 6),
            "province": prov, "near": p["near"], "dist": p["dist"],
            "name_en": p["tags"].get("name:en", ""), "prom": p["prom"],
        })
    rows.sort(key=lambda r: (-r["ele"], r["name"]))
    n = 0
    for i in range(0, len(rows), BATCH):
        n += 1
        chunk = rows[i:i + BATCH]
        path = os.path.join(OUTDIR, f"phase2_batch_{n:02d}.json")
        json.dump(chunk, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(path, len(chunk), chunk[0]["name"], "...", chunk[-1]["name"])
    print("total", len(rows), "batches", n)


if __name__ == "__main__":
    main()
