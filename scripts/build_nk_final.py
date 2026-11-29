#!/usr/bin/env python3
# ساخت حلقهٔ نهایی خراسان شمالی:
#  • مرز با خراسان رضوی: دقیقاً از مسیر خودِ نقشهٔ فعلی (بدون درز)
#  • مرزهای ترکمنستان + گلستان: از دادهٔ واقعی Natural Earth 10m (پروژه‌شده)
import json, re, math
from shapely.geometry import Polygon, Point

ts = open('/home/z/my-project/src/components/site/iran-admin1.ts', encoding='utf-8').read()

def parse_path_pts(d):
    tokens = re.findall(r'[MmLlHhVvZz]|-?\d*\.?\d+', d)
    x=y=0.0; sx=sy=0.0; pts=[]; i=0; started=False
    while i < len(tokens):
        t = tokens[i]
        cmd = t if t in 'MmLlHhVvZz' else 'l'
        if t in 'MmLlHhVvZz': i += 1
        if cmd in 'Zz':
            if started: x,y = sx,sy
            continue
        if cmd in 'Mm':
            a=float(tokens[i]); b=float(tokens[i+1]); i+=2
            if cmd=='m': x+=a; y+=b
            else: x,y=a,b
            sx,sy=x,y; started=True
        elif cmd in 'Ll':
            a=float(tokens[i]); b=float(tokens[i+1]); i+=2
            if cmd=='l': x+=a; y+=b
            else: x,y=a,b
        pts.append((x,y))
    return pts

m = re.search(r'code: "IR30", name: "Razavi Khorasan", labelX: [\d.]+, labelY: [\d.]+, d: "([^"]+)"', ts)
merged = parse_path_pts(m.group(1))

AX0 = dict(lat=25.795014112171714, lng=44.98010157892244, cx=90.9, cy=827.7)
AX2 = dict(lat=39.03592115537464, lng=62.35438988549276, cx=909.1, cy=86.1)
SX=(AX2['cx']-AX0['cx'])/(AX2['lng']-AX0['lng']); X0=AX0['cx']-SX*AX0['lng']
mer=lambda lat: math.log(math.tan(math.pi/4+(lat*math.pi)/360))
SY=(AX0['cy']-AX2['cy'])/(mer(AX2['lat'])-mer(AX0['lat'])); Y0=AX0['cy']+SY*mer(AX0['lat'])
def proj(lat, lng): return (SX*lng+X0, Y0-SY*mer(lat))

ne = json.load(open('/tmp/ne10_admin1.geojson'))
def get_ring(name):
    for f in ne['features']:
        p = f['properties']
        if p.get('admin') == 'Iran' and p.get('name') == name:
            g = f['geometry']
            if g['type'] == 'Polygon': return g['coordinates'][0]
            best = max((Polygon(r[0]) for r in g['coordinates']), key=lambda P: P.area)
            return list(best.exterior.coords)
    raise SystemExit('nf')
nk = get_ring('North Khorasan')  # [(lng, lat), ...] بسته
nk_latlng = [(p[1], p[0]) for p in nk]  # (lat, lng)

# نقاط اتصال: W tri-junction = (36.64, 56.67) = NE idx 77 = merged idx 83
#              E tri-junction = (37.90, 57.73) = NE idx 28 = merged idx 131
w_j = (36.642596, 56.671611)
e_j = (37.90, 57.73)

def nearest_idx(latlng, ring_latlng):
    best, bd = -1, 1e18
    for i, q in enumerate(ring_latlng):
        d = (latlng[0]-q[0])**2 + (latlng[1]-q[1])**2
        if d < bd: bd, best = d, i
    return best, math.sqrt(bd)

iWne, dW = nearest_idx(w_j, nk_latlng)
iEne, dE = nearest_idx(e_j, nk_latlng)
print('NE junction idx:', iWne, round(dW,3), '|', iEne, round(dE,3))
assert iWne == 77 and iEne in (28, 29), f'unexpected junction indices {iWne}, {iEne}'

# مبدأ حلقهٔ NE را روی idx 0 نگه می‌داریم؛
# قطعات: [0..iEne] + rev(merged[83..131]) + [iWne+1..end]
north_part = nk_latlng[0:iEne+1]              # مرز ترکمنستان (شرق) تا سه‌راهی E
seg = merged[83:132]                            # مرز با رضوی W→E در فضای SVG
seg_rev = list(reversed(seg))                   # E→W
west_part = nk_latlng[iWne+1:]                  # مرز غربی + شمالی تا بسته شدن به idx 0

ring = [proj(*t) for t in north_part] + seg_rev + [proj(*t) for t in west_part]

# حذف نقاط تکراری متوالی
out = []
for p in ring:
    if not out or (abs(p[0]-out[-1][0]) > 1e-4 or abs(p[1]-out[-1][1]) > 1e-4):
        out.append(p)
if abs(out[0][0]-out[-1][0]) < 1e-4 and abs(out[0][1]-out[-1][1]) < 1e-4:
    out.pop()
print('NK ring pts:', len(out))

P = Polygon(out)
c = P.centroid
label = (round(c.x, 1), round(c.y, 1))
print('NK svg poly: valid =', P.is_valid, '| area =', round(P.area, 1), '| label =', label)
print('contains simplemaps label (652.9,173.9):', P.contains(Point(652.9, 173.9)))
print('contains Bojnurd:', P.contains(Point(*proj(37.47, 57.33))))
print('contains Jajarm:', P.contains(Point(*proj(37.03, 56.39))))

def ring_to_d(ring):
    pts = [(round(x,1), round(y,1)) for x, y in ring]
    d = f'M{pts[0][0]} {pts[0][1]}L'
    d += ' '.join(f'{x} {y}' for x, y in pts[1:])
    return d + 'z'

d_nk = ring_to_d(out)
print('d len:', len(d_nk))
print('d head:', d_nk[:100])
print('d tail:', d_nk[-100:])

json.dump({'d_nk': d_nk, 'label': label}, open('/tmp/nk_final.json', 'w'), ensure_ascii=False)
print('saved /tmp/nk_final.json')
