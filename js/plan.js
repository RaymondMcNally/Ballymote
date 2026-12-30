/* Shared survey + plan-drawing helpers for the Ballymote site pages.
   Plan units are model millimetres at 1:200 (1 m = 5 mm), origin at the study area's south-west corner, y north.
   Levels are absolute (m OD Malin). Buildings come from data/buildings.json (OpenStreetMap footprints, lidar heights). */
window.loadTown = window.loadGleniff = async function () {
  'use strict';
  if (window.__townP) return window.__townP;
  return (window.__townP = (async () => {
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const $ = id => document.getElementById(id);
  const M2R = 0.2;                     // model mm -> real m

  // ---------- data
  let dem, bj;
  try { [dem, bj] = await Promise.all([fetch('data/dem.json').then(r => r.json()), fetch('data/buildings.json').then(r => r.json())]); }
  catch (e) {
    document.querySelectorAll('canvas').forEach(c => c.insertAdjacentHTML('afterend',
      '<p class="small" style="padding:16px">The interactive drawings need the site served over http (GitHub Pages or a local server).</p>'));
    return null;
  }
  const raw = Uint8Array.from(atob(dem.data), c => c.charCodeAt(0));
  const u16 = new Uint16Array(raw.buffer);
  const GW = dem.w, GH = dem.h, ST = dem.step_mm;
  const W = (GW - 1) * ST, H = (GH - 1) * ST;                 // study area in model mm (1:200)
  const Hm = new Float32Array(GW * GH);
  for (let i = 0; i < Hm.length; i++) Hm[i] = u16[i] === 0 ? NaN : dem.offset_m + u16[i] * dem.scale;
  let lo = Infinity, hi = -Infinity; for (const v of Hm) if (v === v) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const at = (i, j) => Hm[i * GW + j];                       // row i (y), col j (x)
  function height(x, y) {                                     // model mm -> ground level (m OD), bilinear
    const fx = x / ST, fy = y / ST, j = Math.floor(fx), i = Math.floor(fy);
    if (i < 0 || j < 0 || i >= GH - 1 || j >= GW - 1) return NaN;
    const tx = fx - j, ty = fy - i;
    const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j), d = at(i + 1, j + 1);
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  }

  // ---------- buildings, roads, site (model mm)
  const mm = p => [p[0] / M2R, p[1] / M2R];
  const BLD = bj.items.map(b => ({ ...b, pts: b.pts.map(mm), holes: (b.holes || []).map(h => h.map(mm)) }));
  BLD.forEach(b => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, cx = 0, cy = 0;
    b.pts.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); cx += x; cy += y; });
    Object.assign(b, { box: [x0, y0, x1, y1], c: [cx / b.pts.length, cy / b.pts.length] });
  });
  const ROADS = bj.roads.map(r => ({ ...r, pts: r.pts.map(mm) }));
  const SITE = bj.site.map(mm);
  const inPoly = (x, y, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  const inBld = (b, x, y) => x >= b.box[0] && x <= b.box[2] && y >= b.box[1] && y <= b.box[3] && inPoly(x, y, b.pts) && !b.holes.some(h => inPoly(x, y, h));
  const buildingAt = (x, y) => BLD.find(b => inBld(b, x, y)) || null;
  // surface grid (ground + roofs) for shadows, on the same 1 m grid
  const Sm = Float32Array.from(Hm), Bi = new Int16Array(GW * GH).fill(-1);
  BLD.forEach((b, n) => {
    const j0 = Math.max(0, Math.floor(b.box[0] / ST)), j1 = Math.min(GW - 1, Math.ceil(b.box[2] / ST));
    const i0 = Math.max(0, Math.floor(b.box[1] / ST)), i1 = Math.min(GH - 1, Math.ceil(b.box[3] / ST));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (inBld(b, j * ST, i * ST)) { const k = i * GW + j; if (b.roof > Sm[k]) Sm[k] = b.roof; Bi[k] = n; }
  });
  const atS = (i, j) => Sm[i * GW + j];
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; SITE.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
  const MILL = { x: x0, y: y0, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };   // the REG-1 site's box (name kept for shared code)

  // ---------- contour levels: 0.5 m lines, every 2 m drawn bold and labelled
  const CI = 0.5, IDX = 2;
  const LEVELS = []; for (let L = Math.ceil(lo / CI) * CI; L <= hi + 1e-9; L += CI) LEVELS.push(+L.toFixed(2));
  const isIdx = L => Math.abs(L / IDX - Math.round(L / IDX)) < 1e-6;
  const fmtL = L => Number.isInteger(L) ? String(L) : L.toFixed(1);

  // ---------- marching squares (segments, model mm)
  const segCache = {};
  function contour(L) {
    if (segCache[L]) return segCache[L];
    const out = [];
    const lerp = (p, q, vp, vq) => p + (q - p) * ((L - vp) / (vq - vp));
    for (let i = 0; i < GH - 1; i++) for (let j = 0; j < GW - 1; j++) {
      const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j + 1), d = at(i + 1, j);
      if (a !== a || b !== b || c !== c || d !== d) continue;
      const k = (a >= L ? 8 : 0) | (b >= L ? 4 : 0) | (c >= L ? 2 : 0) | (d >= L ? 1 : 0);
      if (k === 0 || k === 15) continue;
      const x = j * ST, y = i * ST;
      const T = [lerp(x, x + ST, a, b), y], R = [x + ST, lerp(y, y + ST, b, c)];
      const B = [lerp(x, x + ST, d, c), y + ST], Lf = [x, lerp(y, y + ST, a, d)];
      const s = (p, q) => out.push(p[0], p[1], q[0], q[1]);
      switch (k) {
        case 1: case 14: s(Lf, B); break; case 2: case 13: s(B, R); break;
        case 3: case 12: s(Lf, R); break; case 4: case 11: s(T, R); break;
        case 5: s(Lf, T); s(B, R); break; case 6: case 9: s(T, B); break;
        case 7: case 8: s(Lf, T); break; case 10: s(T, R); s(Lf, B); break;
      }
    }
    return (segCache[L] = new Float32Array(out));
  }

  const hill = new Image(); hill.src = 'img/hillshade.png';
  await new Promise(r => { hill.onload = r; hill.onerror = r; });

  // ---------- plan view helper
  function Plan(canvas, opts = {}) {
    const ctx = canvas.getContext('2d');
    const P = { canvas, ctx, pad: 10, s: 1, dpr: 1, draw: null };
    P.size = () => {
      const w = canvas.parentElement.clientWidth || 600;
      P.dpr = Math.min(devicePixelRatio || 1, 2);
      P.s = (w - 2 * P.pad) / W;
      const h = Math.round(H * P.s + 2 * P.pad);
      canvas.width = Math.round(w * P.dpr); canvas.height = Math.round(h * P.dpr);
      canvas.style.height = h + 'px';
    };
    P.X = x => P.pad + x * P.s;
    P.Y = y => P.pad + (H - y) * P.s;
    P.inv = (px, py) => [(px - P.pad) / P.s, H - (py - P.pad) / P.s];
    P.base = (o = {}) => {
      const c = ctx; c.setTransform(P.dpr, 0, 0, P.dpr, 0, 0);
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.fillStyle = css('--paper'); c.fillRect(0, 0, canvas.width, canvas.height);
      const dark = isDark(); c.globalAlpha = (o.shadeAlpha ?? 0.85) * (dark ? 0.45 : 1); c.drawImage(hill, P.X(0), P.Y(H), W * P.s, H * P.s); c.globalAlpha = 1;
      const ink = css('--ink'), cut = css('--cut');
      LEVELS.forEach(L => {
        const idx = isIdx(L), half = !idx && Math.abs(L % 1) > 1e-6;
        P.segs(contour(L), idx ? cut : ink, idx ? 1.1 : half ? 0.35 : 0.5, (o.contourAlpha ?? 1) * (idx ? 0.9 : half ? 0.3 : 0.5));
      });
      if (o.buildings !== false) P.buildings(o.buildingAlpha ?? 0.9);
      if (o.labels !== false) P.labels();
    };
    P.segs = (sg, col, lw, alpha = 1) => {
      const c = ctx; c.strokeStyle = col; c.lineWidth = lw; c.globalAlpha = alpha; c.beginPath();
      for (let k = 0; k < sg.length; k += 4) { c.moveTo(P.X(sg[k]), P.Y(sg[k + 1])); c.lineTo(P.X(sg[k + 2]), P.Y(sg[k + 3])); }
      c.stroke(); c.globalAlpha = 1;
    };
    P.poly = (pts, close = true) => { const c = ctx; pts.forEach((p, i) => i ? c.lineTo(P.X(p[0]), P.Y(p[1])) : c.moveTo(P.X(p[0]), P.Y(p[1]))); if (close) c.closePath(); };
    P.buildings = (alpha = 0.9, o = {}) => {
      const c = ctx, dark = isDark();
      c.globalAlpha = alpha; c.lineWidth = o.lw ?? 0.8; c.strokeStyle = css('--ink');
      BLD.forEach(b => {
        c.beginPath(); P.poly(b.pts); b.holes.forEach(h => P.poly(h));
        c.fillStyle = o.fill ? o.fill(b) : (b.name ? (dark ? '#6b5a35' : '#e2c98c') : (dark ? '#4a4f4c' : '#d9d4c8'));
        c.fill('evenodd'); c.stroke();
      });
      c.globalAlpha = 1;
      if (o.numbers) {
        c.font = `500 ${Math.max(7, Math.min(10, 8 * P.s / 0.45))}px "IBM Plex Mono", monospace`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = css('--ink');
        BLD.forEach(b => { const w = (b.box[2] - b.box[0]) * P.s; if (w > 14) c.fillText(b.n, P.X(b.c[0]), P.Y(b.c[1])); });
      }
    };
    P.labels = () => {
      const c = ctx, fs = P.s < 0.3 ? 8.5 : Math.max(9, Math.min(11, 9 * P.s / 0.45));
      c.font = `500 ${fs}px "IBM Plex Mono", monospace`; c.textAlign = 'center'; c.textBaseline = 'middle';
      const placed = [];
      LEVELS.filter(isIdx).forEach(L => {
        const sg = contour(L);
        for (let ax = 120; ax < W; ax += 260) for (let ay = 120; ay < H; ay += 260) {
          let best = -1, bd = 70 * 70;
          for (let k = 0; k < sg.length; k += 4) {
            const mx = (sg[k] + sg[k + 2]) / 2, my = (sg[k + 1] + sg[k + 3]) / 2, d = (mx - ax) ** 2 + (my - ay) ** 2;
            if (d < bd && !buildingAt(mx, my)) { bd = d; best = k; }
          }
          if (best < 0) continue;
          const mx = (sg[best] + sg[best + 2]) / 2, my = (sg[best + 1] + sg[best + 3]) / 2;
          if (placed.some(p => (p[0] - mx) ** 2 + (p[1] - my) ** 2 < 110 * 110)) continue;
          placed.push([mx, my]);
          let ang = Math.atan2(-(sg[best + 3] - sg[best + 1]), sg[best + 2] - sg[best]);
          if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
          c.save(); c.translate(P.X(mx), P.Y(my)); c.rotate(ang);
          const t = fmtL(L), tw = c.measureText(t).width + 6;
          c.fillStyle = css('--paper'); c.fillRect(-tw / 2, -fs / 2 - 1, tw, fs + 2);
          c.fillStyle = css('--cut'); c.fillText(t, 0, 0.5); c.restore();
        }
      });
    };
    P.line = (pts, col, lw, dash) => {
      const c = ctx; c.strokeStyle = col; c.lineWidth = lw; c.setLineDash(dash || []); c.lineJoin = 'round'; c.lineCap = 'round';
      c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(P.X(p[0]), P.Y(p[1])) : c.moveTo(P.X(p[0]), P.Y(p[1]))); c.stroke(); c.setLineDash([]);
    };
    P.tag = (x, y, text, bg, fg) => {
      const c = ctx; c.font = '600 11px "IBM Plex Mono", monospace'; c.textBaseline = 'middle'; c.textAlign = 'left';
      const tw = c.measureText(text).width + 10, px = P.X(x), py = P.Y(y);
      c.fillStyle = bg; c.fillRect(px, py - 9, tw, 18); c.fillStyle = fg; c.fillText(text, px + 5, py + 0.5);
    };
    P.north = () => {
      const c = ctx, x = P.X(W) - 26, y = P.Y(H) + 34;
      c.fillStyle = css('--ink'); c.beginPath(); c.moveTo(x, y - 18); c.lineTo(x + 7, y + 4); c.lineTo(x, y - 1); c.lineTo(x - 7, y + 4); c.closePath(); c.fill();
      c.font = '600 11px "IBM Plex Mono", monospace'; c.textAlign = 'center'; c.fillText('N', x, y + 16);
    };
    P.scalebar = () => {
      const c = ctx, x = P.X(40), y = P.Y(40), len = 100 * P.s; // 100 mm = 20 m
      c.fillStyle = css('--ink'); c.fillRect(x, y - 3, len / 2, 4); c.strokeStyle = css('--ink'); c.lineWidth = 1; c.strokeRect(x, y - 3, len, 4);
      c.font = '500 10px "IBM Plex Mono", monospace'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('20 m', x + len + 6, y - 1);
    };
    P.site = (active) => {
      const c = ctx; c.strokeStyle = active ? css('--gold') : css('--accent'); c.lineWidth = active ? 3 : 2; c.setLineDash(active ? [] : [5, 3]);
      c.beginPath(); P.poly(SITE); c.stroke(); c.setLineDash([]);
      if (active) { c.globalAlpha = 0.18; c.fillStyle = css('--gold'); c.fill(); c.globalAlpha = 1; }
      P.tag(MILL.x - 10, MILL.y + MILL.h + 22, 'REG-1 site', active ? css('--gold') : css('--accent'), active ? '#1d2120' : '#fff');
    };
    P.mill = P.site;
    P.roads = (alpha = 0.9) => {
      ctx.globalAlpha = alpha;
      ROADS.forEach(r => { const foot = /footway|path|steps|pedestrian|cycleway/.test(r.cls); P.line(r.pts, foot ? css('--water') : (isDark() ? '#8d9492' : '#7b827f'), foot ? 1.2 : 1.4, foot ? [3, 3] : [6, 4]); });
      ctx.globalAlpha = 1;
    };
    P.road = P.roads; P.water = P.roads;
    P.streetNames = () => {
      const c = ctx; c.font = 'italic 500 10px "IBM Plex Mono", monospace'; c.fillStyle = css('--muted'); c.textAlign = 'center'; c.textBaseline = 'middle';
      const done = new Set();
      ROADS.forEach(r => {
        const n = r.local || r.name; if (!n || /^(service|residential|footway|path|unclassified|tertiary)$/.test(n) || done.has(n)) return;
        let best = 0, k = 0; for (let i = 1; i < r.pts.length; i++) { const d = Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]); if (d > best) { best = d; k = i; } }
        if (best * P.s < 60) return; done.add(n);
        const a = r.pts[k - 1], b = r.pts[k]; let ang = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
        c.save(); c.translate(P.X((a[0] + b[0]) / 2), P.Y((a[1] + b[1]) / 2)); c.rotate(ang); c.fillText(n, 0, -7); c.restore();
      });
    };
    return P;
  }
  function isDark() { const m = css('--paper').match(/#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i); return m ? (parseInt(m[1], 16) + parseInt(m[2], 16) + parseInt(m[3], 16)) / 3 < 100 : false; }
  return { css, $, W, H, M2R, GW, GH, ST, Hm, Sm, Bi, at, atS, height, contour, Plan, BLD, ROADS, SITE, MILL, RIVER: [], TRIB: [], ROAD: [],
           buildingAt, inPoly, lo, hi, CI, IDX, LEVELS, isIdx, fmtL, isDark, hill, ITM: dem.itm };
  })());
};
