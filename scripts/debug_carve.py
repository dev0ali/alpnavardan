#!/usr/bin/env python3
# دیباگ: ساخت حلقه‌های NK و Razavi با جست‌وجوی همهٔ ترکیب‌ها
import json, re, math
from shapely.geometry import LineString, Polygon, Point

ts = open('/home/z/my-project/src/components/site/iran-admin1.ts', encoding='utf-8').read()

def parse_path_subpaths(d):
    """مسیر SVG → لیست زیرمسیرها (هر کدام لیست نقاط مطلق)."""
    tokens = re.findall(r'[MmLlHhVvZz]|-?\d*\.?\d+', d)
    subs = []; cur = None
    x = y = 0.0; sx = sy = 0.0
    i = 0
    while i < len(tokens):
        t = tokens[i]
        cmd = t if t in 'MmLlHhVvZz' else 'l'
        if t in 'MmLlHhVvZz': i += 1
        if cmd in 'Mm':
            a = float(tokens[i]); b = float(tokens[i+1]); i += 2
            if cmd == 'm': x += a; y += b
            else: x, y = a, b
            if cur: subs.append(cur)
            cur = [(x, y)]
            sx, sy = x, y
        elif cmd in 'Zz':
            if cur:
                cur.append((sx, sy))
                subs.append(cur); cur = None
            x, y = sx, sy
        else:
            a = float(tokens[i]); b = float(tokens[i+1]); i += 2
            if cmd == 'l': x += a; y += b
            else: x, y = a, b
            if cmd in 'HhVv': pass
            if cur is None: cur = [(x, y)]
            else: cur.append((x, y))
    if cur: subs.append(cur)
    return subs

def parse_path_pts(d):
    tokens = re.findall(r'[MmLlHhVvZz]|-?\d*\.?\d+', d)
    x = y = 0.0; sx = sy = 0.0; pts = []
    i = 0; started = False
    while i < len(tokens):
        t = tokens[i]
        cmd = t if t in 'MmLlHhVvZz' else 'l'
        if t in 'MmLlHhVvZz': i += 1
        if cmd in 'Zz':
            if started: x, y = sx, sy
            continue
        if cmd in 'Mm':
            a = float(tokens[i]); b = float(tokens[i+1]); i += 2
            if cmd == 'm': x += a; y += b
            else: x, y = a, b
            sx, sy = x, y; started = True
        elif cmd in 'Ll':
            a = float(tokens[i]); b = float(tokens[i+1]); i += 2
            if cmd == 'l': x += a; y += b
            else: x, y = a, b
        pts.append((x, y))
    return pts

m = re.search(r'code: "IR30", name: "Razavi Khorasan", labelX: [\d.]+, labelY: [\d.]+, d: "([^"]+)"', ts)
d_rz = m.group(1)
print('M count in merged path:', len(re.findall(r'[Mm](?=[\d.\-])', d_rz.replace('l', ' ').replace('h', ' ').replace('v', ' ').replace('z', ''))) if False else d_rz.count('M'), d_rz.count('m'), d_rz.count('z'), d_rz.count('Z'))
subs = parse_path_subpaths(d_rz)
print('subpaths:', len(subs), [len(s) for s in subs])
merged = parse_path_pts(d_rz)
print('merged pts (flat):', len(merged))

# ---------- projection ----------
AX0 = dict(lat=25.795014112171714, lng=44.98010157892244, cx=90.9, cy=827.7)
AX2 = dict(lat=39.03592115537464, lng=62.35438988549276, cx=909.1, cy=86.1)
SX = (AX2['cx']-AX0['cx'])/(AX2['lng']-AX0['lng']); X0 = AX0['cx']-SX*AX0['lng']
mer = lambda lat: math.log(math.tan(math.pi/4+(lat*math.pi)/360))
SY = (AX0['cy']-AX2['cy'])/(mer(AX2['lat'])-mer(AX0['lat'])); Y0 = AX0['cy']+SY*mer(AX0['lat'])
def proj(lat, lng): return (SX*lng+X0, Y0-SY*mer(lat))

ne = json.load(open('/tmp/ne10_admin1.geojson'))
def get_ring(name):
    for f in ne['features']:
        p = f['properties']
        if p.get('admin') == 'Iran' and p.get('name') == name:
            g = f['geometry']
            rings = g['coordinates'] if g['type'] == 'Polygon' else None
            if rings is None:
                best = max((Polygon(r[0]) for r in g['coordinates']), key=lambda P: P.area)
                return list(best.exterior.coords)
            return rings[0]
    raise SystemExit('nf')
nk_ring = get_ring('North Khorasan')
rz_ring = get_ring('Razavi Khorasan')
# مساحت درججه‌ای
print('NE NK ring pts:', len(nk_ring), 'closed area deg2:', round(Polygon(nk_ring).area, 3))
print('NE RZ ring pts:', len(rz_ring), 'closed area deg2:', round(Polygon(rz_ring).area, 3))
# کلاه‌چسب‌ها: نقاط NK که به Razavi نزدیک‌اند
from shapely.geometry import MultiPoint
rz_poly = Polygon(rz_ring)
dists = [Point(pt).distance(rz_poly) for pt in nk_ring]
close = [(i, d) for i, d in enumerate(dists) if d < 0.02]
print('NK vertices within 2km of Razavi:', len(close))
# درصدها
import collections
buckets = collections.Counter()
for d in dists: buckets[round(d, 1)] += 1
print('dist histogram (deg):', dict(sorted(buckets.items())))
