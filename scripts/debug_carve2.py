#!/usr/bin/env python3
# دیباگ نهایی: چاپ قطعات و آزمودن ترکیب‌ها
import json, re, math
from shapely.geometry import Polygon, Point

ts = open('/home/z/my-project/src/components/site/iran-admin1.ts', encoding='utf-8').read()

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
merged = parse_path_pts(m.group(1))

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
            if g['type'] == 'Polygon': return g['coordinates'][0]
            best = max((Polygon(r[0]) for r in g['coordinates']), key=lambda P: P.area)
            return list(best.exterior.coords)
    raise SystemExit('nf')
nk_ring = get_ring('North Khorasan')  # (lng, lat)
rz_poly = Polygon(get_ring('Razavi Khorasan'))

# رئوس NK روی مرز مشترک (فاصله < 3km = 0.03deg)
flags = [Point(pt).distance(rz_poly) < 0.03 for pt in nk_ring]
runs = []
cur = []
for i, f in enumerate(flags):
    if f: cur.append(i)
    else:
        if cur: runs.append(cur); cur = []
if cur: runs.append(cur)
if len(runs) > 1 and runs[0] and runs[-1] and runs[0][0] == 0 and runs[-1][-1] == len(flags)-1:
    runs[0] = [i - len(flags) for i in runs[-1]] + runs[0]
    runs.pop()
for r in runs: print('run len:', len(r), 'from idx', r[0], 'to', r[-1])
runs.sort(key=lambda r: -len(r))
border_run = runs[0]
# نقاط مرز مشترک به ترتیب حلقهٔ NK
run_pts = [(nk_ring[i][1], nk_ring[i][0]) for i in border_run]  # (lat, lng)
# نرمال‌سازی جهت: از W (lng کوچک) به E
if run_pts[0][1] > run_pts[-1][1]:
    run_pts = list(reversed(run_pts))
print('shared border: from', run_pts[0], 'to', run_pts[-1], 'pts:', len(run_pts))
shared_svg = [proj(*t) for t in run_pts]
print('shared svg first/last:', [round(v,1) for v in shared_svg[0]], [round(v,1) for v in shared_svg[-1]])
print('shared svg bbox:', [round(min(p[0] for p in shared_svg),1), round(min(p[1] for p in shared_svg),1), round(max(p[0] for p in shared_svg),1), round(max(p[1] for p in shared_svg),1)])

def nearest_vertex_idx(pt, ring):
    best, bd = -1, 1e18
    for i, q in enumerate(ring):
        d = (pt[0]-q[0])**2 + (pt[1]-q[1])**2
        if d < bd: bd, best = d, i
    return best, math.sqrt(bd)

iW, dW = nearest_vertex_idx(shared_svg[0], merged)
iE, dE = nearest_vertex_idx(shared_svg[-1], merged)
print('W snap idx', iW, 'dist', round(dW,2), 'E snap idx', iE, 'dist', round(dE,2))

N = len(merged)
def arc(i_from, i_to):
    out = []
    i = i_from
    while i != i_to:
        out.append(merged[i])
        i = (i + 1) % N
    out.append(merged[i_to])
    return out

arc1 = arc(iW, iE)
arc2 = arc(iE, iW)
print('arc1 pts:', len(arc1), 'bbox:', [round(min(p[0] for p in arc1),1), round(min(p[1] for p in arc1),1), round(max(p[0] for p in arc1),1), round(max(p[1] for p in arc1),1)])
print('arc2 pts:', len(arc2), 'bbox:', [round(min(p[0] for p in arc2),1), round(min(p[1] for p in arc2),1), round(max(p[0] for p in arc2),1), round(max(p[1] for p in arc2),1)])

nk_label = (652.9, 173.9)
shared_EW = shared_svg  # W→E
for name, a, sh_rev in [('arc1+sharedRev', arc1, True), ('arc1+sharedFwd', arc1, False),
                          ('arc2+sharedRev', arc2, True), ('arc2+sharedFwd', arc2, False)]:
    sh = list(reversed(shared_EW)) if sh_rev else shared_EW
    ring = [merged[iW]] + a[1:-1] + [merged[iE]] + sh[1:-1] + [merged[iW]]
    # dedup
    out = []
    for p in ring:
        if not out or (abs(p[0]-out[-1][0]) > 1e-4 or abs(p[1]-out[-1][1]) > 1e-4):
            out.append(p)
    if out[0] == out[-1]: out.pop()
    P = Polygon(out)
    print(f'{name}: pts={len(out)} valid={P.is_valid} area={round(P.area,1)} containsNK={P.contains(Point(*nk_label))}')
