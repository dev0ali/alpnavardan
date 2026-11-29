#!/usr/bin/env python3
"""اعمال پلان کالیبراسیون OSM روی دیتابیس (با بکاپ VACUUM INTO)."""
import json
import sqlite3

DB = "/home/z/my-project/db/custom.db"
BAK = "/home/z/my-project/db/custom.pre-osm-calibration-2026-11-26.bak"
PLAN = "/home/z/my-project/scripts/osm_calibration_plan.json"


def main() -> None:
    plan = json.load(open(PLAN, encoding="utf-8"))
    con = sqlite3.connect(DB)
    cur = con.cursor()

    # بکاپ
    cur.execute("VACUUM INTO ?", (BAK,))
    print(f"بکاپ: {BAK}")

    main_n = sub_n = 0
    for key, p in plan.items():
        if "::m" in key:
            pid, idx = key.split("::m")
            i = int(idx) - 1
            cur.execute("SELECT extraMarkers FROM Peak WHERE id=?", (pid,))
            row = cur.fetchone()
            if not row:
                print(f"  !! رکورد {key} یافت نشد")
                continue
            try:
                markers = json.loads(row[0] or "[]")
            except Exception:  # noqa: BLE001
                markers = []
            if not (0 <= i < len(markers)) or not isinstance(markers[i], dict):
                print(f"  !! نشانگر {key} خارج از محدوده است")
                continue
            markers[i]["lat"] = p["lat"]
            markers[i]["lng"] = p["lng"]
            cur.execute("UPDATE Peak SET extraMarkers=? WHERE id=?", (json.dumps(markers, ensure_ascii=False), pid))
            sub_n += 1
        else:
            cur.execute("UPDATE Peak SET lat=?, lng=? WHERE id=?", (p["lat"], p["lng"], key))
            main_n += 1

    # تغییر نام رندون → رندان + توضیح
    cur.execute("SELECT id FROM Peak WHERE name='رندون'")
    r = cur.fetchone()
    if r:
        cur.execute("UPDATE Peak SET name='رندان', description=REPLACE(description, 'رندون (رندان)', 'رندان') WHERE id=?", (r[0],))
        print("تغییر نام: رندون → رندان")

    con.commit()
    cur.execute("SELECT COUNT(*) FROM Peak")
    print(f"اعمال شد: {main_n} قلهٔ اصلی + {sub_n} نشانگر فرعی · مجموع رکوردها: {cur.fetchone()[0]}")
    con.close()


if __name__ == "__main__":
    main()
