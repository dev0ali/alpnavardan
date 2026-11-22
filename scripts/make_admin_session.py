#!/usr/bin/env python3
"""Create an admin session directly (DB row + HMAC token) and print the cookie value."""
import sqlite3, hmac, hashlib, base64, json, time, sys

con = sqlite3.connect("/home/z/my-project/db/custom.db")
cur = con.cursor()
cur.execute("SELECT id, role, passwordHash FROM Member WHERE role='admin' LIMIT 1")
uid, role, ph = cur.fetchone()
print("admin uid:", uid, file=sys.stderr)

secret = open("/home/z/my-project/db/.auth-secret", "rb").read().strip()

now = int(time.time() * 1000)
ttl = 60 * 60 * 1000  # 1h
sid = "testsession" + str(now)
cur.execute(
    "INSERT INTO MemberSession (id, memberId, ip, device, browser, createdAt, lastSeenAt, expiresAt, revokedAt) VALUES (?,?,?,?,?,?,?,?,NULL)",
    (sid, uid, "127.0.0.1", "دسکتاپ", "Chrome", now, now, now + ttl),
)
con.commit()
con.close()

def b64u(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).decode().rstrip("=")

def pv(hash: str) -> str:
    d = hmac.new(secret, ("pw:" + hash).encode(), hashlib.sha256).digest()
    return b64u(d)[:22]

payload = {"uid": uid, "role": role, "exp": now + ttl, "pv": pv(ph), "sid": sid}
body = b64u(json.dumps(payload, separators=(",", ":")).encode())
sig = b64u(hmac.new(secret, body.encode(), hashlib.sha256).digest())
print(f"{body}.{sig}")
