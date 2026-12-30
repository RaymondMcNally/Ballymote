"""Base underlays for Stage 2 (site analysis): print at 100% and trace. Run from the website folder:
    python3 tools/make_base_ballymote.py
Writes downloads/base/*.pdf and img/base/*.png from data/dem.json and data/buildings.json."""
import json, base64, os
import numpy as np, matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon as MPoly, Rectangle
plt.rcParams['font.family'] = 'DejaVu Sans'; plt.rcParams['pdf.fonttype'] = 42
os.makedirs('downloads/base', exist_ok=True); os.makedirs('img/base', exist_ok=True)
d = json.load(open('data/dem.json')); Z = np.frombuffer(base64.b64decode(d['data']), '<u2').reshape(d['h'], d['w']) * 0.01
B = json.load(open('data/buildings.json'))
X, Y = np.meshgrid(np.arange(d['w']) * 1.0, np.arange(d['h']) * 1.0)
MM = 1 / 25.4
GREY = '#9a9a9a'

def sheet(name, title, paper, scale, box, ci, note):
    """paper (w,h) mm; scale 1:n; box (x0,y0,x1,y1) in metres of the model area."""
    W, H = paper
    fig = plt.figure(figsize=(W * MM, H * MM))
    m = 12; tb = 62                                       # margin, title block width (mm)
    mw, mh = (box[2] - box[0]) * 1000 / scale, (box[3] - box[1]) * 1000 / scale   # map size on paper (mm)
    ax = fig.add_axes([m / W, (H - m - mh) / H, mw / W, mh / H])
    ax.set_xlim(box[0], box[2]); ax.set_ylim(box[1], box[3]); ax.set_aspect('equal'); ax.axis('off')
    lv = np.arange(np.floor(Z.min() / ci) * ci, Z.max() + ci, ci)
    idx = [l for l in lv if abs(l / 2 - round(l / 2)) < 1e-6]
    ax.contour(X, Y, Z, levels=[l for l in lv if l not in idx], colors=GREY, linewidths=0.18)
    cs = ax.contour(X, Y, Z, levels=idx, colors='#6a6a6a', linewidths=0.4)
    ax.clabel(cs, fmt='%d', fontsize=4.5, inline_spacing=1)
    for b in B['items']:
        ax.add_patch(MPoly(b['pts'], closed=True, fill=False, ec='#3a3a3a', lw=0.3))
        if scale <= 500:
            c = np.mean(b['pts'], axis=0)
            if box[0] < c[0] < box[2] and box[1] < c[1] < box[3]: ax.text(c[0], c[1], b['n'], fontsize=3.2 if scale == 500 else 4.5, ha='center', va='center', color='#777')
    for r in B['roads']:
        p = np.array(r['pts']); ax.plot(p[:, 0], p[:, 1], color='#b5b5b5', lw=0.35, ls=(0, (4, 2)))
    s = np.array(B['site'] + [B['site'][0]]); ax.plot(s[:, 0], s[:, 1], color='#c0432a', lw=0.9, ls=(0, (6, 2, 1.5, 2)))
    ax.add_patch(Rectangle((box[0], box[1]), box[2] - box[0], box[3] - box[1], fill=False, ec='k', lw=0.6))
    # title block
    tx = (W - m - tb) / W
    t = fig.add_axes([tx, m / H, tb / W, (H - 2 * m) / H]); t.axis('off'); t.set_xlim(0, tb); t.set_ylim(0, H - 2 * m)
    t.add_patch(Rectangle((0, 0), tb, H - 2 * m, fill=False, lw=0.6))
    yy = H - 2 * m - 10
    for lab, val in [('PROJECT', 'Project 2 · Comm[unity] Spaces:\nBridging the Void'), ('STAGE', '2 · Site analysis'), ('SITE', 'REG-1, Abbey Terrace /\nTeeling Street, Ballymote'), ('DRAWING', title), ('SCALE', f'1:{scale} @ {"A1" if W == 841 else "A2" if W == 594 else "A3"}'), ('NAME', ''), ('DATE', '')]:
        t.text(3, yy, lab, fontsize=4.5, color='#777'); t.text(3, yy - 4.2, val, fontsize=6.5, va='top'); yy -= 15 if '\n' in val else 11
        t.plot([0, tb], [yy + 3, yy + 3], color='#bbb', lw=0.3)
    # north point and scale bar
    ny = yy - 18; t.annotate('', xy=(12, ny + 12), xytext=(12, ny - 2), arrowprops=dict(arrowstyle='-|>', lw=0.8, color='k')); t.text(12, ny + 14, 'N', ha='center', fontsize=7, weight='bold')
    bar = 50 if scale >= 1000 else 20 if scale >= 500 else 10
    L = bar * 1000 / scale; t.add_patch(Rectangle((24, ny + 2), L / 2, 2, color='k')); t.add_patch(Rectangle((24, ny + 2), L, 2, fill=False, lw=0.5))
    t.text(24, ny - 3, '0', fontsize=5); t.text(24 + L, ny - 3, f'{bar} m', fontsize=5, ha='center')
    t.text(3, ny - 14, note, fontsize=5, va='top', color='#444', linespacing=1.35)
    fig.savefig(f'downloads/base/{name}.pdf'); fig.savefig(f'img/base/{name}.png', dpi=40); plt.close(fig)
    print(name, round(mw), 'x', round(mh), 'mm')

NOTE = ('Underlay, not a finished drawing:\ntrace your own freehand base over it.\n\n'
        'Contours every 0.5 m, 2 m lines\nlabelled, levels in m OD Malin\n(OPW 2011 lidar, 2 m grid, CC BY 4.0).\n\n'
        'Buildings: OpenStreetMap footprints\n(ODbL), numbered as on the website\nand the model kit.\n\n'
        'Red dash-dot: the REG-1 site,\ntraced from the brief (approx.).\n\nPrint at 100%: check the scale bar.')
sheet('Ballymote_1-500_A1_model_area', 'Model area: town centre\n300 × 200 m', (841, 594), 500, (0, 0, 300, 200), 0.5, NOTE)
sheet('Ballymote_1-1000_A3_location', 'Location: town centre\n300 × 200 m', (420, 297), 1000, (0, 0, 300, 200), 1.0, NOTE.replace('every 0.5 m', 'every 1 m'))
sheet('Ballymote_1-200_A2_site', 'The REG-1 site and its\nneighbours, 90 × 70 m', (594, 420), 200, (75, 112, 165, 182), 0.5, NOTE)
