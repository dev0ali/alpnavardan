#!/usr/bin/env python3
"""Final pre-merge checks: members, homeSections, createdAt direction, new program guides."""
import json, sqlite3, os

EXTRACTED = "/home/z/my-project/scripts/restore-work/extracted"
DB = "/home/z/my-project/db/custom.db"

def load(t):
    with open(os.path.join(EXTRACTED, "db", t + ".json"), encoding="utf-8") as f:
        return json.load(f)

conn = sqlite3.connect(f"file:{DB}?mode=ro", uri=True)
conn.row_factory = sqlite3.Row
def db_rows(table):
    return [dict(r) for r in conn.execute(f"SELECT * FROM [{table}]")]

# Members
print("=== MEMBERS ===")
bm = {r["id"]: r for r in load("member")}
cm = {r["id"]: r for r in db_rows("Member")}
for mid in set(bm) & set(cm):
    diffs = [k for k in bm[mid] if bm[mid][k] != cm[mid].get(k)]
    if diffs:
        print(f"  ~ {bm[mid].get('fullName', mid[:8])}: differs in {diffs}")
        for k in diffs:
            b, c = str(bm[mid][k]), str(cm[mid][k])
            print(f"      {k}: backup={b[:70]} | current={c[:70]}")

# homeSections full diff
print("\n=== homeSections full ===")
bs = {r["key"]: r["value"] for r in load("setting")}
cs = {r["key"]: r["value"] for r in db_rows("Setting")}
bb = json.loads(bs["homeSections"]); cc = json.loads(cs["homeSections"])
for xb, xc in zip(bb, cc):
    if xb != xc:
        print(f"  section {xb.get('key')}: backup={json.dumps(xb, ensure_ascii=False)[:300]}")
        print(f"  section {xc.get('key')}: current={json.dumps(xc, ensure_ascii=False)[:300]}")
if len(bb) != len(cc):
    print(f"  LEN differs: backup={len(bb)} current={len(cc)}")

# footerConfig full diff (only the calendar link?)
print("\n=== footerConfig full ===")
bf = json.loads(bs["footerConfig"]); cf = json.loads(cs["footerConfig"])
def walk(a, b, path=""):
    if type(a) != type(b):
        print(f"  {path}: TYPE {type(a).__name__} vs {type(b).__name__}")
        return
    if isinstance(a, dict):
        for k in set(a) | set(b):
            if k not in a: print(f"  {path}.{k}: only current={str(b[k])[:60]}")
            elif k not in b: print(f"  {path}.{k}: only backup={str(a[k])[:60]}")
            else: walk(a[k], b[k], f"{path}.{k}")
    elif isinstance(a, list):
        if len(a) != len(b):
            print(f"  {path}: list len backup={len(a)} current={len(b)}")
        for i, (xa, xb2) in enumerate(zip(a, b)):
            walk(xa, xb2, f"{path}[{i}]")
    else:
        if a != b:
            print(f"  {path}: backup={str(a)[:60]} | current={str(b)[:60]}")
walk(bf, cf)

# Program createdAt direction
print("\n=== common program createdAt ===")
bp = {r["id"]: r for r in load("program")}
cp = {r["id"]: r for r in db_rows("Program")}
newer_b = newer_c = 0
for pid in set(bp) & set(cp):
    if bp[pid]["createdAt"] > cp[pid]["createdAt"]: newer_b += 1
    elif bp[pid]["createdAt"] < cp[pid]["createdAt"]: newer_c += 1
print(f"  backup-newer={newer_b}  current-newer={newer_c}  (of {len(set(bp)&set(cp))} common)")
for pid in list(set(bp) & set(cp))[:3]:
    print(f"  e.g. {bp[pid]['slug']}: backup={bp[pid]['createdAt']} current={cp[pid]['createdAt']}")

# guide fields of the 4 NEW programs
print("\n=== NEW programs guide ===")
for pid, r in bp.items():
    if pid not in cp:
        g = json.loads(r["guide"]) if isinstance(r.get("guide"), str) else r.get("guide")
        av = (g or {}).get("avatar", "")
        crew = (g or {}).get("crew", [])
        print(f"  {r['slug']}: guide.avatar={'base64:' + str(len(av)) + ' chars' if av.startswith('data:') else av or 'EMPTY'} | crew={[{'avatar': ('base64:'+str(len(c.get('avatar',''))) if str(c.get('avatar','')).startswith('data:') else c.get('avatar',''))} for c in crew]}")

# new articles author avatar fields?
print("\n=== article fields (backup new) ===")
ba = {r["slug"]: r for r in load("article")}
ca = {r["slug"]: r for r in db_rows("Article")}
for s in set(ba) - set(ca):
    r = ba[s]
    print(f"  {s}: keys={sorted(r.keys())}")

# bookings detail: memberId / programSlug
print("\n=== new bookings ===")
bbk = {r["id"]: r for r in load("booking")}
cbk = {r["id"]: r for r in db_rows("Booking")}
member_ids = {r["id"]: r.get("fullName", "?") for r in db_rows("Member")}
for bid, r in bbk.items():
    if bid not in cbk:
        print(f"  program={r['programSlug']:28s} member={member_ids.get(r.get('memberId'), r.get('memberId'))} name={r['fullName']} activeKey={r.get('activeKey')}")

conn.close()
