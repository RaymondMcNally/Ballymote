"""Build the Ballymote data for this website from the As Water Arrives town data
(SligoTown_Site_Models: data/towns/ballymote). Run from the website folder:

    python3 tools/make_ballymote.py /path/to/SligoTown_Site_Models/data/towns/ballymote

Writes data/site.json (site pack, 0.4 m grid), data/dem.json (1 m grid for the plan pages),
data/buildings.json, img/hillshade.png. Needs numpy scipy shapely pyproj pillow.
"""
import sys, json, base64, math
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
from shapely.geometry import Polygon, MultiPolygon, LineString, box, Point
from shapely.ops import unary_union
from pyproj import Transformer
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/stm/data/towns/ballymote'
OUT = '.'
TOWN_O = (564317.0, 813677.0)              # town model origin (ITM) = SW corner of the town data
X0, Y0, WM, HM = 1695.0, 1945.0, 300.0, 200.0   # study area in the town frame (m): 300 x 200 m
E0, N0 = TOWN_O[0] + X0, TOWN_O[1] + Y0       # ITM of the study area's south-west corner

# REG-1 site, traced from the brief's aerial photo (town frame, m); about 1,100 m2 (brief: 1,103 m2)
SITE = [(1801, 2084.5), (1801.5, 2113), (1822, 2124), (1832, 2104), (1834, 2082), (1817, 2082.5)]

# ---------- ground: 2 m DTM -> 0.4 m and 1 m grids (cubic)
n = 1788
dtm = np.fromfile(SRC + '/model/dtm2m.bin', '<i2').reshape(n, n).astype(np.float32) / 100.0
dtm[dtm < -100] = np.nan
def grid(step):
    w, h = int(round(WM / step)) + 1, int(round(HM / step)) + 1
    xs = (X0 + np.arange(w) * step) / 2.0
    ys = (Y0 + np.arange(h) * step) / 2.0
    YY, XX = np.meshgrid(ys, xs, indexing='ij')
    Z = map_coordinates(np.nan_to_num(dtm, nan=0), [YY, XX], order=3, mode='nearest')
    return Z.astype(np.float32), w, h
Z4, w4, h4 = grid(0.4)
Z1, w1, h1 = grid(1.0)
lo, hi = float(np.nanmin(Z4)), float(np.nanmax(Z4))
print('ground', round(lo, 2), round(hi, 2))

def u16b64(Z, scale, off=0.0):
    u = np.clip(np.round((Z - off) / scale) + 1, 1, 65535).astype('<u2')
    return base64.b64encode(u.tobytes()).decode()

# ---------- buildings
B = json.load(open(SRC + '/buildings.json'))
area = box(X0, Y0, X0 + WM, Y0 + HM)
site = Polygon(SITE)
print('site area m2', round(site.area))
items = []
for it in B['items']:
    use, g, eave, roof, top, h, est, fa, polys = it
    geo = unary_union([Polygon(p[0], p[1:]) for p in polys]).buffer(0)
    if geo.is_empty or not geo.intersects(area): continue
    c = geo.representative_point()
    if not area.contains(c): continue
    if site.contains(c):                       # buildings on REG-1 in 2011, since cleared (the site is a field now)
        print('cleared from site:', B['uses'][use], h); continue
    geo = geo.intersection(area)
    parts = [geo] if isinstance(geo, Polygon) else [q for q in getattr(geo, 'geoms', []) if isinstance(q, Polygon)]
    for q in parts:
        if q.area < 4: continue
        q = q.simplify(0.15)
        # ground under the footprint, from the 1 m grid
        xs = np.array(q.exterior.coords)
        minx, miny, maxx, maxy = q.bounds
        gs = []
        for yy in np.arange(math.floor(miny), math.ceil(maxy) + 1):
            for xx in np.arange(math.floor(minx), math.ceil(maxx) + 1):
                if q.buffer(0.5).contains(Point(xx, yy)):
                    gs.append(Z1[int(min(h1 - 1, max(0, yy - Y0))), int(min(w1 - 1, max(0, xx - X0)))])
        gmin = float(min(gs)) if gs else float(g); gmean = float(np.mean(gs)) if gs else float(g)
        rf = float(roof) if roof is not None else gmean + float(h)
        items.append(dict(use=B['uses'][use], g=round(gmin, 2), gm=round(gmean, 2), roof=round(rf, 2), h=round(rf - gmean, 2),
                          est=int(est), q=q))
# number in 20 m bands from the north edge, west to east
items.sort(key=lambda b: (int((Y0 + HM - b['q'].representative_point().y) // 20), b['q'].representative_point().x))
NAMED = {}
def name_of(b):
    c = b['q'].representative_point()
    if b['use'] == 'Ruin' and c.distance(Point(1729, 2076)) < 15: return 'Ballymote Friary (ruin)'
    if b['use'] == 'Church' and c.distance(Point(1714, 2001)) < 20: return 'Church of the Immaculate Conception'
    if b['use'] == 'Church' and c.distance(Point(1975, 1983)) < 20: return 'Emlaghfad Parish Church'
    if b['use'] == 'Public building' and c.distance(Point(1766, 2074)) < 20: return 'Loftus Hall'
    return ''
bl = []
for i, b in enumerate(items):
    q = b['q']
    ring = [[round(x - X0, 2), round(y - Y0, 2)] for x, y in list(q.exterior.coords)[:-1]]
    holes = [[[round(x - X0, 2), round(y - Y0, 2)] for x, y in list(r.coords)[:-1]] for r in q.interiors]
    bl.append(dict(n=i + 1, use=b['use'], name=name_of(b), g=b['g'], gm=b['gm'], roof=b['roof'], h=b['h'], est=b['est'],
                   a=round(q.area, 1), pts=ring, holes=holes))
print('buildings', len(bl), 'estimated', sum(b['est'] for b in bl), 'tallest', max(b['h'] for b in bl))

# ---------- roads and names (OSM)
T = Transformer.from_crs(4326, 2157, always_xy=True)
roads = []
R = json.load(open(SRC + '/roads.json'))
for f in R['features']:
    gm = f['geometry']; ls = [gm['coordinates']] if gm['type'] == 'LineString' else gm['coordinates']
    for l in ls:
        p = [T.transform(*c) for c in l]
        L = LineString([(x - TOWN_O[0], y - TOWN_O[1]) for x, y in p]).intersection(area)
        segs = [L] if isinstance(L, LineString) else [s for s in getattr(L, 'geoms', []) if isinstance(s, LineString)]
        for s in segs:
            if s.length < 3: continue
            roads.append(dict(name=f['properties'].get('name') or '', cls=f['properties'].get('fclass') or '',
                              pts=[[round(x - X0, 1), round(y - Y0, 1)] for x, y in s.coords]))
# The brief names the road along the site's west side Abbey Terrace (OSM: Sligo Road)
for r in roads:
    if r['name'] == 'Sligo Road' and min(p[0] for p in r['pts']) < 120 and max(p[0] for p in r['pts']) > 60: r['local'] = 'Abbey Terrace'

# ---------- write
toLL = Transformer.from_crs(2157, 4326, always_xy=True)
lon, lat = toLL.transform(E0 + 125, N0 + 145)
site_pts = [[round(x - X0, 2), round(y - Y0, 2)] for x, y in SITE]
feats = [dict(id='site', kind='boundary', name='REG-1 site', pts=site_pts, note='Regeneration site REG-1, Abbey Terrace / Teeling Street (traced from the brief aerial; about 1,070 m²).')]
for i, r in enumerate(roads):
    if r['cls'] in ('footway', 'path', 'steps', 'cycleway'): kind = 'path'
    else: kind = 'road'
    feats.append(dict(id=f'r{i}', kind=kind, name=r.get('local') or r['name'] or r['cls'], pts=r['pts']))
for b in bl:
    if b['name']: feats.append(dict(id=f'b{b["n"]}', kind='building', name=b['name'], pts=b['pts']))
pack = {
    'format': 'sitekit-pack', 'version': 1, 'id': 'ballymote', 'name': 'Ballymote town centre', 'place': 'Ballymote, Co. Sligo', 'year': '2027',
    'survey': 'OPW 2011 lidar, 2 m bare-earth DTM (Irish Public Sector Data, CC BY 4.0); buildings © OpenStreetMap contributors (ODbL), heights from the lidar',
    'notes': 'Project 2 · Comm[unity] Spaces: Bridging the Void', 'lat': round(lat, 6), 'lon': round(lon, 6), 'tz': 'Europe/Dublin', 'north': 0,
    'levelOffset': 0, 'contourInterval': 0.5, 'indexInterval': 2, 'absolute': True, 'itm': [E0, N0], 'geo': {'epsg': 2157, 'origin': [E0, N0]}, 'focus': 'site',
    'grid': {'w': w4, 'h': h4, 'step': 0.4, 'scale': 0.01, 'enc': 'u16-b64', 'data': u16b64(Z4, 0.01)},
    'features': feats,
}
json.dump(pack, open(OUT + '/data/site.json', 'w'), separators=(',', ':'))
dem = {'step_mm': 5, 'w': w1, 'h': h1, 'offset_m': 0, 'scale': 0.01, 'nodata': 0, 'absolute': True, 'lo': round(lo, 2), 'hi': round(hi, 2),
       'itm': [E0, N0], 'data': base64.b64encode((np.clip(np.round(Z1 / 0.01), 1, 65535)).astype('<u2').tobytes()).decode()}
json.dump(dem, open(OUT + '/data/dem.json', 'w'), separators=(',', ':'))
json.dump({'note': 'Footprints © OpenStreetMap contributors (ODbL); heights from the OPW 2011 lidar (DSM minus DTM). est = 1: no lidar roof, default height. '
           'g = lowest ground under the footprint, gm = mean ground, roof = roof level (m OD), h = roof − mean ground. Coordinates: metres from the study area\'s SW corner '
           f'(ITM {E0:.0f} E, {N0:.0f} N).', 'origin': [E0, N0], 'size': [WM, HM], 'items': bl, 'roads': roads, 'site': site_pts},
          open(OUT + '/data/buildings.json', 'w'), separators=(',', ':'))

# hillshade, 5 px per metre (= 1 px per mm at 1:200), north up
Zh = gaussian_filter(Z1, 0.6)
up = 5
Zu = map_coordinates(Zh, np.meshgrid(np.arange(h1 * up - up + 1) / up, np.arange(w1 * up - up + 1) / up, indexing='ij'), order=3)
gy, gx = np.gradient(Zu, 1 / up)
az, alt = math.radians(315), math.radians(40)
slope = np.arctan(np.hypot(gx, gy) * 3)            # ×3 exaggeration: the town is gentle
aspect = np.arctan2(-gx, gy)
hs = np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az - aspect)
v = np.clip(200 + (hs - np.sin(alt)) * 260, 120, 255).astype(np.uint8)[::-1]
a = np.full_like(v, 255)
Image.fromarray(np.dstack([v, v, v, a]), 'RGBA').save(OUT + '/img/hillshade.png', optimize=True)
print('done', w4, h4, w1, h1, 'lat', lat, 'lon', lon)

# contour game: 2 m grid, one byte per node (255 = no data), heights above the lowest ground
Z2 = Z1[::2, ::2]
q = (hi - lo) / 254
u8 = np.clip(np.round((Z2 - lo) / q), 0, 254).astype(np.uint8)
gd = {'w': int(Z2.shape[1]), 'h': int(Z2.shape[0]), 'step': 2, 'lo': round(lo, 2), 'q': round(q, 4), 'data': base64.b64encode(u8[::-1].tobytes()).decode()}
open(OUT + '/js/contour-game-data.js', 'w').write('window.GLENIFF = ' + json.dumps(gd, separators=(',', ':')) + ';\n')
print('game grid', gd['w'], gd['h'])
