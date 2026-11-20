import json, urllib.request, sqlite3, sys

ALLOWED = {"در حال ثبت\u200cنام", "تکمیل ظرفیت", "به\u200cزودی"}
con = sqlite3.connect("db/custom.db")
slugs = [r[0] for r in con.execute("SELECT slug FROM Program WHERE published=1")]
diffs = dict(con.execute("SELECT slug, difficulty FROM Program"))
provs = dict(con.execute("SELECT slug, province FROM Program"))

fail = 0
for slug in slugs:
    with urllib.request.urlopen(f"http://localhost:3000/api/programs/{slug}", timeout=30) as r:
        data = json.load(r)
    sim = data["similar"]
    titles = [(s["title"], s["status"]) for s in sim]
    bad = [t for t, st in titles if st not in ALLOWED]
    ok = (len(sim) <= 2) and not bad and all(s["slug"] != slug for s in sim)
    # explain the candidate pool (province OR difficulty match, minus self)
    pool = [s for s in slugs if s != slug and (provs.get(s) == provs.get(slug) or diffs.get(s) == diffs.get(slug))]
    pool_disp = [f"{s}({diffs.get(s)},{provs.get(s)})" for s in pool]
    print(("PASS" if ok else "FAIL") + f" {slug} difficulty={diffs.get(slug)!r} prov={provs.get(slug)!r}")
    print(f"     suggested: {titles if titles else '—'}  | pool: {pool_disp}")
    if not ok:
        fail += 1
        print(f"     BAD: {bad}, count={len(sim)}")
sys.exit(1 if fail else 0)
