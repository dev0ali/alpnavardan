#!/usr/bin/env python3
# تراش خراسان شمالی از مسیر ادغام‌شدهٔ «خراسان رضوی» simplemaps:
# مرزهای بیرونی دقیقاً از هندسهٔ خود نقشه + مرز داخلی NK↔Razavi از دادهٔ واقعی Natural Earth
import json, re, math
from shapely.geometry import LineString, Polygon, Point

# ---------- 1) هندسهٔ فعلی (simplemaps) ----------
ts_path = '/home/z/my-project/src/components/site/iran-admin1.ts'
ts = open(ts_path, encoding='utf-8').read()

def parse_path(d):
    tokens = re.findall(r'[MmLlHhVvZz]|-?\d*\.?\d+', d)
    x = y = 0.0; sx = sy = 0.0; pts = []
    i = 0; started = False
    while i < len(tokens):
        t = tokens[i]
        cmd = t if t in 'MmLlHhVvZz' else 'l'
        if t in 'MmLlHhVvZz':
            i += 1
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
merged = parse_path(m.group(1))

# ---------- 2) تصویرسازی مِرکیتور (کالیبراسیون خود نقشه) ----------
AX0 = dict(lat=25.795014112171714, lng=44.98010157892244, cx=90.9, cy=827.7)
AX2 = dict(lat=39.03592115537464, lng=62.35438988549276, cx=909.1, cy=86.1)
SX = (AX2['cx']-AX0['cx'])/(AX2['lng']-AX0['lng'])
X0 = AX0['cx'] - SX*AX0['lng']
mer = lambda lat: math.log(math.tan(math.pi/4 + (lat*math.pi)/360))
SY = (AX0['cy']-AX2['cy'])/(mer(AX2['lat'])-mer(AX0['lat']))
Y0 = AX0['cy'] + SY*mer(AX0['lat'])
def proj(lat, lng):
    return (SX*lng + X0, Y0 - SY*mer(lat))

# ---------- 3) Natural Earth ----------
ne = json.load(open('/tmp/ne10_admin1.geojson'))
def get_poly(name):
    for f in ne['features']:
        p = f['properties']
        if p.get('admin') == 'Iran' and p.get('name') == name:
            g = f['geometry']
            if g['type'] == 'Polygon':
                return Polygon(g['coordinates'][0])
            return max((Polygon(r[0]) for r in g['coordinates']), key=lambda P: P.area)
    raise SystemExit('not found: ' + name)

nk = get_poly('North Khorasan')
rz = get_poly('Razavi Khorasan')
print('NE NK area km2:', round(nk.area * 111.32 * 111.32 * math.cos(math.radians(37)) / 100, -1) * 10)
print('NE RZ area km2:', round(rz.area * 111.32 * 111.32 * math.cos(math.radians(35)) / 100, -1) * 10)

# ---------- 4) مرز مشترک: بخشی از حلقهٔ NK که به Razavi چسبیده است ----------
rz_buf = rz.buffer(0.012)  # ~1.3 km — تلورانس عدم تطابق رئوس NE
nk_ring = list(nk.exterior.coords)
on_border = [rz_buf.contains(Point(pt)) for pt in nk_ring]

# بلندترین دنبالهٔ پیوسته از رئوس مرزی
runs = []
cur = []
for i, flag in enumerate(on_border):
    if flag:
        cur.append(i)
    else:
        if cur: runs.append(cur); cur = []
if cur: runs.append(cur)
# دنبالهٔ حلقه‌ای (wrap)
if runs and len(runs) > 1 and runs[0] and runs[-1] and runs[0][0] == 0 and runs[-1][-1] == len(on_border)-1:
    runs[0] = runs[-1] + [i - len(on_border) for i in runs[0]]
    runs.pop()
runs.sort(key=lambda r: -len(r))
border_run = runs[0]
print('border vertex run:', len(border_run), 'of', len(nk_ring))

# نقاط سه‌راهی: تقاطع مرزهای بیرونی
sh = nk.boundary.intersection(rz.boundary)
if sh.geom_type == 'MultiLineString':
    sh = sorted(sh.geoms, key=lambda L: -L.length)[0]
tj = list(sh.coords)  # دو سر (lng,lat)
print('tri-junctions (lng,lat):', tj)

def to_latlng(pt):  # GeoJSON (lng,lat) → (lat,lng)
    return (pt[1], pt[0])

# دنبالهٔ مرزی → polyline از NW (lng کوچک‌تر) به SE
run_pts = [to_latlng(nk_ring[i % len(nk_ring)]) for i in border_run]
if run_pts[0][1] > run_pts[-1][1]:
    run_pts = list(reversed(run_pts))
w_latlng, e_latlng = run_pts[0], run_pts[-1]
print('shared run endpoints (lat,lng):', w_latlng, e_latlng)

w_svg = proj(*w_latlng)
e_svg = proj(*e_latlng)

# ---------- 5) اسنپ به رئوس حلقهٔ ادغام‌شده ----------
def nearest_vertex_idx(pt, ring):
    best, bd = -1, 1e18
    for i, q in enumerate(ring):
        d = (pt[0]-q[0])**2 + (pt[1]-q[1])**2
        if d < bd: bd, best = d, i
    return best, math.sqrt(bd)

iW, dW = nearest_vertex_idx(w_svg, merged)
iE, dE = nearest_vertex_idx(e_svg, merged)
print('W junction: idx', iW, 'dist', round(dW,2), 'svg', [round(v,1) for v in merged[iW]])
print('E junction: idx', iE, 'dist', round(dE,2), 'svg', [round(v,1) for v in merged[iE]])
assert dW < 6 and dE < 6, 'junction snap failed'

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
nk_label = (652.9, 173.9)
min_d = lambda pts, pt: min(math.hypot(p[0]-pt[0], p[1]-pt[1]) for p in pts)
north_arc = arc1 if min_d(arc1, nk_label) < min_d(arc2, nk_label) else arc2
south_arc = arc2 if north_arc is arc1 else arc1
if north_arc[0] != merged[iW]:
    north_arc = list(reversed(north_arc))
if south_arc[0] != merged[iW]:
    south_arc = list(reversed(south_arc))
print('north arc pts:', len(north_arc), 'south arc pts:', len(south_arc))

# ---------- 6) حلقه‌های نهایی ----------
shared_svg_WE = [proj(*t) for t in run_pts]
shared_svg_WE[0] = merged[iW]
shared_svg_WE[-1] = merged[iE]

def dedup(pts):
    out = []
    for p in pts:
        if not out or (abs(p[0]-out[-1][0]) > 1e-4 or abs(p[1]-out[-1][1]) > 1e-4):
            out.append(p)
    return out

nk_ring_svg = dedup([merged[iW]] + north_arc[1:-1] + [merged[iE]] + list(reversed(shared_svg_WE)))
rz_ring_svg = dedup([merged[iW]] + south_arc[1:-1] + [merged[iE]] + shared_svg_WE)
for ring in (nk_ring_svg, rz_ring_svg):
    if ring[0] == ring[-1]:
        ring.pop()

P_nk = Polygon(nk_ring_svg)
P_rz = Polygon(rz_ring_svg)
print('NK poly: valid', P_nk.is_valid, '| contains label', P_nk.contains(Point(*nk_label)), '| area', round(P_nk.area,1), flush=True)
print('RZ poly: valid', P_rz.is_valid, '| contains label', P_rz.contains(Point(756.8, 287.0)), '| area', round(P_rz.area,1), flush=True)
try:
    print('overlap:', round(P_nk.buffer(0).intersection(P_rz.buffer(0)).area, 4), flush=True)
except Exception as ex:
    print('overlap check skipped:', ex, flush=True)

def ring_to_d(ring):
    pts = [(round(x,1), round(y,1)) for x, y in ring]
    d = f'M{pts[0][0]} {pts[0][1]}l'
    d += ' '.join(f'{x} {y}' for x, y in pts[1:])
    return d + 'z'

d_nk = ring_to_d(nk_ring_svg)
d_rz = ring_to_d(rz_ring_svg)
print('NK d len:', len(d_nk), '| RZ d len:', len(d_rz))

json.dump({'d_nk': d_nk, 'd_rz': d_rz}, open('/tmp/khorasan_carve.json', 'w'), ensure_ascii=False)
print('saved /tmp/khorasan_carve.json')
