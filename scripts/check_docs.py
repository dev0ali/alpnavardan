import sqlite3, json

con = sqlite3.connect('/home/z/my-project/db/custom.db')
cur = con.cursor()
cur.execute("SELECT fullName, docsJson FROM Member WHERE docsJson LIKE '%/api/auth/docs/%' OR docsJson LIKE '%/uploads/docs/%'")
rows = cur.fetchall()
if not rows:
    print("no member docs referencing files")
for name, dj in rows:
    print('MEMBER:', name)
    for d in json.loads(dj):
        if d.get('userFile') or d.get('adminFile'):
            print(json.dumps(d, ensure_ascii=False, indent=2))
