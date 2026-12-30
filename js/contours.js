/* Reading contours in Ballymote: layers, reader, gradient + section (with buildings), street elevation, water, quiz.
   Uses js/plan.js (data/dem.json, data/buildings.json). Plan units: model mm at 1:200, levels m OD. */
(async function () {
  'use strict';
  const G = await window.loadTown(); if (!G) return;
  const { css, $, W, H, M2R, GW, GH, ST, at, height, contour, Plan, BLD, ROADS, SITE, MILL, LEVELS, isIdx } = G;
  const plans = [];
  const redrawAll = () => plans.forEach(p => { p.size(); p.draw(); });
  const BASE = Math.floor(G.lo);                 // the baseboard level: 65 m OD
  const TOPK = Math.ceil(G.hi) - BASE;           // sheets for the whole study area

  // ================= 01 LAYERS =================
  // The town's ground built from 1 m sheets of board (5 mm at 1:200). The slider sets how many sheets are stacked.
  const lvl = $('lvl'); lvl.max = TOPK; if (+lvl.value > TOPK) lvl.value = Math.min(4, TOPK);
  const qOf = (h, L) => Math.min(Math.floor(h - BASE + 1e-6), L);   // which sheet a point sits on
  const tone = (q, L) => q >= L ? css('--sheet-top') : (q % 2 ? css('--sheet-a') : css('--sheet-b'));
  const slicePlan = Plan($('slicePlan'));
  slicePlan.draw = () => {
    const L = +lvl.value, P = slicePlan, c = P.ctx;
    P.base({ contourAlpha: 0, labels: false, buildings: false });
    const cs = P.s * ST + 0.6;
    for (let i = 0; i < GH; i++) for (let j = 0; j < GW; j++) {
      const h = at(i, j); if (h !== h) continue;
      c.fillStyle = tone(qOf(h, L), L);
      c.fillRect(P.X(j * ST) - P.s * ST / 2, P.Y(i * ST) - P.s * ST / 2, cs, cs);
    }
    for (let k = 1; k < L; k++) P.segs(contour(BASE + k), css('--ink'), 0.6, 0.35);
    P.segs(contour(BASE + L), css('--cut'), 2.6, 1);
    if ($('lvlBld')?.checked) P.buildings(0.55, { lw: 0.5 });
    P.site(false); P.north();
  };
  plans.push(slicePlan);

  // 3D
  const stage = $('sliceStage'), glc = $('sliceGL');
  let render3d = () => {}, setBld = () => {};
  if (window.THREE) {
    const renderer = new THREE.WebGLRenderer({ canvas: glc, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, 1, 10, 40000);
    const ctl = new THREE.OrbitControls(cam, glc); ctl.enableDamping = true; ctl.maxPolarAngle = Math.PI * 0.49;
    scene.add(new THREE.HemisphereLight(0xffffff, 0x80857f, 0.6));
    const sun = new THREE.DirectionalLight(0xfff4e6, 0.75); sun.position.set(-800, 1200, -600); scene.add(sun);
    const Yof = h => (h - BASE) * 5;   // level (m OD) -> model mm above the baseboard
    // ghost of the real ground
    const pos = new Float32Array(GW * GH * 3), idx = [];
    for (let i = 0; i < GH; i++) for (let j = 0; j < GW; j++) {
      const h = at(i, j), k = (i * GW + j) * 3;
      pos[k] = j * ST - W / 2; pos[k + 1] = h === h ? Yof(h) : 0; pos[k + 2] = -(i * ST - H / 2);
    }
    for (let i = 0; i < GH - 1; i++) for (let j = 0; j < GW - 1; j++) { const a = i * GW + j, b = a + 1, c = a + GW, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const ghostMat = new THREE.MeshStandardMaterial({ color: 0x7d827c, roughness: 0.95, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
    const ghost = new THREE.Mesh(g, ghostMat); ghost.renderOrder = 2; scene.add(ghost);
    // buildings as blocks, standing on the sheet under their lowest corner
    const bMat = new THREE.MeshLambertMaterial({ color: 0xf2efe8 }), bMatN = new THREE.MeshLambertMaterial({ color: 0xe2c98c });
    const blocks = new THREE.Group(); scene.add(blocks);
    const buildBlocks = L => {
      blocks.children.forEach(m => m.geometry.dispose()); blocks.clear();
      BLD.forEach(b => {
        const q = qOf(b.g, L), top = Yof(b.roof); if (q < 0) return;
        const shape = new THREE.Shape(b.pts.map(([x, y]) => new THREE.Vector2(x - W / 2, y - H / 2)));
        b.holes.forEach(h => shape.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x - W / 2, y - H / 2)))));
        const depth = Math.max(1, top - Yof(BASE + q));
        const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
        geo.rotateX(-Math.PI / 2); geo.translate(0, Yof(BASE + q), 0);
        blocks.add(new THREE.Mesh(geo, b.name ? bMatN : bMat));
      });
    };
    // stepped board model
    const stepMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    let steps = null;
    const col = new THREE.Color();
    const buildSteps = L => {
      const P = [], C = [];
      const half = ST / 2, ok = (i, j) => i >= 0 && j >= 0 && i < GH && j < GW && at(i, j) === at(i, j);
      const quad = (a, b, c, d, cl) => { P.push(...a, ...b, ...c, ...a, ...c, ...d); for (let n = 0; n < 6; n++) C.push(cl.r, cl.g, cl.b); };
      const shade = (q, k) => { col.set(tone(q, L)); return col.clone().multiplyScalar(k); };
      for (let i = 0; i < GH; i++) for (let j = 0; j < GW; j++) {
        if (!ok(i, j)) continue;
        const q = qOf(at(i, j), L), y = Yof(BASE + q), x = j * ST - W / 2, z = -(i * ST - H / 2);
        quad([x - half, y, z + half], [x + half, y, z + half], [x + half, y, z - half], [x - half, y, z - half], shade(q, 1));
        for (const [di, dj] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
          const ni = i + di, nj = j + dj, nq = ok(ni, nj) ? qOf(at(ni, nj), L) : -1;
          if (nq >= q) continue;
          const y0 = Yof(BASE + Math.max(nq, -1)), cl = shade(q, 0.72);
          if (dj === 1) quad([x + half, y0, z + half], [x + half, y0, z - half], [x + half, y, z - half], [x + half, y, z + half], cl);
          if (dj === -1) quad([x - half, y0, z - half], [x - half, y0, z + half], [x - half, y, z + half], [x - half, y, z - half], cl);
          if (di === 1) quad([x + half, y0, z - half], [x - half, y0, z - half], [x - half, y, z - half], [x + half, y, z - half], cl);
          if (di === -1) quad([x - half, y0, z + half], [x + half, y0, z + half], [x + half, y, z + half], [x - half, y, z + half], cl);
        }
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      sg.computeVertexNormals();
      return new THREE.Mesh(sg, stepMat);
    };
    const lineMat = new THREE.LineBasicMaterial({ color: 0xc0432a });
    let lines = null;
    const setLevel = L => {
      if (steps) { scene.remove(steps); steps.geometry.dispose(); }
      steps = buildSteps(L); scene.add(steps);
      if (lines) { scene.remove(lines); lines.geometry.dispose(); }
      const sg = contour(BASE + L), p = new Float32Array(sg.length / 2 * 3);
      for (let k = 0, m = 0; k < sg.length; k += 2, m += 3) { p[m] = sg[k] - W / 2; p[m + 1] = Yof(BASE + L) + 0.8; p[m + 2] = -(sg[k + 1] - H / 2); }
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(p, 3));
      lines = new THREE.LineSegments(lg, lineMat); lines.renderOrder = 3; scene.add(lines);
      blocks.visible = !!$('lvlBld')?.checked && L >= TOPK;
      if (blocks.visible) buildBlocks(L);
    };
    setBld = () => setLevel(+lvl.value);
    let moved = false; ctl.addEventListener('start', () => moved = true);
    const fit = () => {
      const r = stage.getBoundingClientRect();
      renderer.setSize(r.width, r.height, false); cam.aspect = r.width / Math.max(1, r.height); cam.updateProjectionMatrix();
      if (!moved) {
        const vf = THREE.MathUtils.degToRad(cam.fov) / 2, hf = Math.atan(Math.tan(vf) * cam.aspect);
        const d = Math.hypot(W, H) * 0.5 / Math.sin(Math.min(vf, hf));
        cam.position.copy(new THREE.Vector3(-0.45, 0.62, 0.64).normalize().multiplyScalar(d)); ctl.target.set(0, 20, 0); ctl.update();
      }
    };
    render3d = () => { scene.background = new THREE.Color(css('--stage')); lineMat.color.set(css('--cut')); setLevel(+lvl.value); };
    new ResizeObserver(fit).observe(stage); fit(); render3d();
    lvl.addEventListener('input', () => setLevel(+lvl.value));
    (function loop() { ctl.update(); renderer.render(scene, cam); requestAnimationFrame(loop); })();
  }
  const lvlSay = () => {
    const L = +lvl.value; $('lvlTxt').textContent = BASE + L;
    const n = $('lvlSheets'); if (n) n.textContent = L === 1 ? '1 sheet' : L + ' sheets';
    const note = $('lvlNote'); if (note) note.textContent = L >= TOPK ? 'Every sheet is down: the buildings go on now.' : `Buildings go on once all ${TOPK} sheets are down.`;
  };
  lvl.addEventListener('input', () => { lvlSay(); slicePlan.draw(); });
  $('lvlBld')?.addEventListener('change', () => { setBld(); slicePlan.draw(); });
  lvlSay();
  const playB = $('lvlPlay'); let playT = null;
  if (playB) playB.onclick = () => {
    if (playT) { clearInterval(playT); playT = null; playB.textContent = 'Stack the sheets'; return; }
    lvl.value = 1; lvl.dispatchEvent(new Event('input')); playB.textContent = 'Stop';
    playT = setInterval(() => {
      if (+lvl.value >= +lvl.max) { clearInterval(playT); playT = null; playB.textContent = 'Stack the sheets'; return; }
      lvl.value = +lvl.value + 1; lvl.dispatchEvent(new Event('input'));
    }, 500);
  };

  // ================= 03 READER =================
  const m = (x, y) => [x * 5, y * 5];            // study-area metres -> model mm
  const road = n => ROADS.filter(r => r.name === n);
  const FEATS = [
    { k: 'site', t: 'The REG-1 site · gentle slope', d: 'Between about 67.9 and 69.3 m OD: barely two contours cross it. It falls gently, about 1:25, towards the junction in its south-west corner. Level enough to build on without big retaining walls, steep enough that a long ground floor would need a step or a ramp.' },
    { k: 'teeling', t: 'Teeling Street · a street that climbs', d: 'From the junction at about 68.4 m the street rises gently to Lord Edward Street (70.2 m, about 1:44), then more steeply to the east edge of the area (74.9 m, about 1:26). Watch the contours cross the street: each crossing is half a metre up.' },
    { k: 'bank', t: 'The bank behind Tubbercurry Road · steep', d: 'Contours bunch into a narrow band running south-west to north-east: about 6 m of height in 10–15 m, steeper than 1:2 in places. It is the edge of the higher ground the town centre stands on. Gardens and back walls step down it.' },
    { k: 'plateau', t: 'The town centre · level ground on top', d: 'East of the bank the lines spread far apart: a broad shelf at 73–75 m that carries Lord Edward Street and the backs of the Teeling Street plots. Most of the commercial core stands on it.' },
    { k: 'low', t: 'Abbey Terrace, the friary and the church · low ground', d: 'The west of the area is the lowest ground, 65–67 m OD. The friary ruin, Loftus Hall and the Church of the Immaculate Conception stand on it, with the graveyard. Water from the town centre drains this way.' },
    { k: 'ne', t: 'North of Teeling Street · rising again', d: 'Behind the north side of the street the ground climbs to about 76 m in the north-east corner. The long plots run uphill from the street, so their back gardens are higher than their shopfronts.' },
  ];
  const readPlan = Plan($('readPlan'));
  let feat = 'site';
  readPlan.draw = () => {
    const P = readPlan, c = P.ctx, gold = css('--gold');
    P.base({ contourAlpha: 0.85, buildingAlpha: 0.6 });
    P.roads(0.7);
    const ring = (cx, cy, rx, ry, a) => { c.strokeStyle = gold; c.lineWidth = 3; c.beginPath(); c.ellipse(P.X(cx * 5), P.Y(cy * 5), rx * 5 * P.s, ry * 5 * P.s, a, 0, Math.PI * 2); c.stroke(); };
    if (feat === 'teeling') road('Teeling Street').forEach(r => P.line(r.pts, gold, 6));
    if (feat === 'bank') { c.strokeStyle = gold; c.lineWidth = 7; c.globalAlpha = 0.75; c.lineCap = 'round'; c.beginPath(); [[96, 18], [110, 40], [124, 70], [140, 98], [152, 118]].forEach((p, i) => { const [x, y] = m(...p); i ? c.lineTo(P.X(x), P.Y(y)) : c.moveTo(P.X(x), P.Y(y)); }); c.stroke(); c.globalAlpha = 1; }
    if (feat === 'plateau') ring(200, 70, 75, 45, -0.15);
    if (feat === 'low') ring(40, 95, 42, 70, 0.1);
    if (feat === 'ne') ring(262, 182, 40, 18, 0.25);
    P.site(feat === 'site');
    P.streetNames();
    P.north(); P.scalebar();
  };
  plans.push(readPlan);
  const fl = $('feat');
  fl.innerHTML = FEATS.map((f, i) => `<li data-k="${f.k}" tabindex="0" class="${f.k === feat ? 'on' : ''}"><span class="k">${i + 1}</span><div><b>${f.t}</b><span>${f.d}</span></div></li>`).join('');
  const pickFeat = li => { if (!li) return; feat = li.dataset.k; fl.querySelectorAll('li').forEach(x => x.classList.toggle('on', x === li)); readPlan.draw(); };
  fl.addEventListener('click', e => pickFeat(e.target.closest('li')));
  fl.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickFeat(e.target.closest('li')); } });

  // ================= 04 MEASURE =================
  const PRESETS = { site: [m(124, 96), m(118, 194)], bank: [m(20, 100), m(160, 60)], street: [m(115, 133), m(298, 188)], cross: [m(172, 112), m(169, 186)] };
  let A = PRESETS.site[0].slice(), B = PRESETS.site[1].slice(), ex = 2, drag = null;
  const mp = Plan($('measurePlan'));
  mp.draw = () => {
    const P = mp, c = P.ctx;
    P.base({ contourAlpha: 0.85, buildingAlpha: 0.7 }); P.roads(0.6); P.site(false);
    c.strokeStyle = css('--ink'); c.lineWidth = 2.5; c.beginPath(); c.moveTo(P.X(A[0]), P.Y(A[1])); c.lineTo(P.X(B[0]), P.Y(B[1])); c.stroke();
    [[A, 'A'], [B, 'B']].forEach(([p, t]) => {
      c.fillStyle = css('--accent'); c.beginPath(); c.arc(P.X(p[0]), P.Y(p[1]), 9, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#fff'; c.font = '600 11px "IBM Plex Mono", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, P.X(p[0]), P.Y(p[1]) + 0.5);
    });
    P.north(); P.scalebar();
  };
  plans.push(mp);
  const cv = $('measurePlan');
  const evPos = e => { const r = cv.getBoundingClientRect(); return mp.inv(e.clientX - r.left, e.clientY - r.top); };
  const clamp = p => [Math.max(5, Math.min(W - 6, p[0])), Math.max(5, Math.min(H - 6, p[1]))];
  cv.addEventListener('pointerdown', e => {
    const p = evPos(e), dA = Math.hypot(p[0] - A[0], p[1] - A[1]), dB = Math.hypot(p[0] - B[0], p[1] - B[1]);
    const near = 26 / mp.s;
    if (dA < near && dA <= dB) drag = 'A'; else if (dB < near) drag = 'B';
    else { A = clamp(p); B = clamp(p); drag = 'B'; }
    cv.setPointerCapture(e.pointerId); update();
  });
  cv.addEventListener('pointermove', e => { if (!drag) return; const p = clamp(evPos(e)); if (drag === 'A') A = p; else B = p; update(); });
  cv.addEventListener('pointerup', () => drag = null);
  document.querySelectorAll('[data-preset]').forEach(b => b.onclick = () => { [A, B] = PRESETS[b.dataset.preset].map(p => p.slice()); update(); });
  document.querySelectorAll('[data-ex]').forEach(b => b.onclick = () => {
    ex = +b.dataset.ex; document.querySelectorAll('[data-ex]').forEach(x => x.setAttribute('aria-pressed', x === b)); section();
  });
  document.querySelectorAll('[data-ex]').forEach(x => x.setAttribute('aria-pressed', +x.dataset.ex === ex));

  const fmtRatio = g => g < 1e-4 ? 'level' : `1:${(1 / g) >= 100 ? Math.round(1 / g) : (1 / g).toFixed(1)}`;
  function samples() {
    const len = Math.hypot(B[0] - A[0], B[1] - A[1]) * M2R, n = Math.max(2, Math.round(len * 2));
    const s = [];
    for (let k = 0; k <= n; k++) { const t = k / n; const x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t; s.push({ d: len * t, h: height(x, y), x, y, b: G.buildingAt(x, y) }); }
    return { len, s };
  }
  function verdict(g) {
    if (g <= 1 / 50) return ['level', 'Level', 'TGD M treats 1:50 or flatter as level: an accessible route needs no ramp features.'];
    if (g <= 1 / 20) return ['gentle', 'Gently sloped', 'Between 1:50 and 1:20: an accessible path without handrails or landings as a ramp.'];
    if (g <= 1 / 12) return ['ramp', 'Ramp territory', 'Steeper than 1:20: needs ramp flights with landings. 1:20 for up to 10 m, 1:15 for up to 5 m, 1:12 for no more than 2 m.'];
    if (g <= 1 / 2) return ['steep', 'Too steep for a ramp', 'Steeper than 1:12: use steps, or wind the route across the slope to make it shallower.'];
    return ['scramble', 'Bank or wall', 'Steeper than 1:2: a bank or a retaining wall. Building here means retaining walls.'];
  }
  function update() {
    mp.draw();
    const { len, s } = samples();
    const ok = s.filter(p => p.h === p.h);
    if (len < 2 || ok.length < 2) {
      ['mLen', 'mRise', 'mGrad', 'mPct', 'mMax', 'mEnds'].forEach(id => $(id).textContent = '—');
      $('verdict').dataset.k = ''; $('verdict').innerHTML = '<b>Drag out a longer line</b><span>Pull the ends at least a few metres apart.</span>';
      section(); return;
    }
    const h0 = ok[0].h, h1 = ok[ok.length - 1].h, rise = h1 - h0, g = Math.abs(rise) / len;
    let mx = 0; for (let k = 10; k < s.length; k++) { const a = s[k - 10].h, b = s[k].h; if (a === a && b === b) mx = Math.max(mx, Math.abs(b - a) / (s[k].d - s[k - 10].d)); }
    $('mLen').textContent = `${len.toFixed(1)} m`;
    $('mRise').textContent = `${rise >= 0 ? '+' : '−'}${Math.abs(rise).toFixed(1)} m`;
    $('mGrad').textContent = fmtRatio(g);
    $('mPct').textContent = `${(g * 100).toFixed(1)}% · ${(Math.atan(g) * 180 / Math.PI).toFixed(1)}°`;
    $('mMax').textContent = mx ? fmtRatio(mx) : '—';
    $('mEnds').textContent = `${h0.toFixed(1)} → ${h1.toFixed(1)}`;
    const [k, t, d] = verdict(g);
    $('verdict').dataset.k = k; $('verdict').innerHTML = `<b>${t}</b><span>${d}${mx > g * 1.6 && mx > 1 / 12 ? ` The steepest 5 m along the line is ${fmtRatio(mx)}, so the route is not even.` : ''}</span>`;
    section();
  }
  function section() {
    const svg = $('sectionSvg');
    const { len, s } = samples(); const ok = s.filter(p => p.h === p.h);
    if (len < 2 || ok.length < 2) { svg.setAttribute('viewBox', '0 0 900 120'); svg.innerHTML = `<text x="450" y="60" text-anchor="middle" fill="${css('--muted')}" font-family="IBM Plex Mono, ui-monospace, monospace" font-size="13">Draw a line on the plan to see its section</text>`; return; }
    // buildings cut by the line: runs of samples inside the same footprint
    const runs = []; let cur = null;
    s.forEach(p => { if (p.b && cur && cur.b === p.b) cur.d1 = p.d; else if (p.b) { cur = { b: p.b, d0: p.d, d1: p.d }; runs.push(cur); } else cur = null; });
    let lo = Math.min(...ok.map(p => p.h)), hi = Math.max(...ok.map(p => p.h), ...runs.map(r => r.b.roof));
    lo = Math.floor(lo - 1); hi = Math.ceil(hi + 1);
    const ml = 48, mr = 16, mt = 18, mb = 34, VW = 900;
    let sx = (VW - ml - mr) / len, sy = sx * ex;
    let ph = (hi - lo) * sy;
    if (ph > 420) { sy = 420 / (hi - lo); sx = sy / ex; ph = 420; }
    if (ph < 90) { const extra = (90 - ph) / sy / 2; lo -= extra; hi += extra; ph = 90; }
    const VH = Math.round(ph + mt + mb), pw = len * sx;
    const X = d => ml + d * sx, Y = h => mt + (hi - h) * sy;
    const ink = css('--ink'), mut = css('--muted'), rule = css('--rule'), cut = css('--cut'), board = css('--board');
    const F = 'font-family="IBM Plex Mono, ui-monospace, monospace"';
    let o = '';
    const yStep = (hi - lo) > 30 ? 5 : (hi - lo) > 12 ? 2 : 1;
    for (let h = Math.ceil(lo); h <= hi; h++) {
      if (h % yStep) continue;
      o += `<line x1="${ml}" x2="${ml + pw}" y1="${Y(h)}" y2="${Y(h)}" stroke="${rule}" stroke-width="${h % 5 ? 0.5 : 1}"/>`;
      o += `<text x="${ml - 6}" y="${Y(h) + 3.5}" text-anchor="end" font-size="10" fill="${mut}" ${F}>${h}</text>`;
    }
    const xStep = len > 250 ? 50 : len > 100 ? 20 : len > 40 ? 10 : 5;
    for (let d = 0; d <= len + 0.01; d += xStep) o += `<line x1="${X(d)}" x2="${X(d)}" y1="${mt + ph}" y2="${mt + ph + 5}" stroke="${mut}"/><text x="${X(d)}" y="${mt + ph + 17}" text-anchor="middle" font-size="10" fill="${mut}" ${F}>${d} m</text>`;
    // buildings first, so the ground line runs over their feet
    runs.forEach(r => {
      const b = r.b, x0 = X(Math.max(0, r.d0 - 0.25)), x1 = X(Math.min(len, r.d1 + 0.25));
      const inRun = s.filter(p => p.d >= r.d0 && p.d <= r.d1 && p.h === p.h), base = Math.min(b.gm, ...inRun.map(p => p.h));
      o += `<rect x="${x0}" y="${Y(b.roof)}" width="${Math.max(1.5, x1 - x0)}" height="${Math.max(0, Y(base) - Y(b.roof))}" fill="${b.name ? css('--gold') : css('--sheet-top')}" fill-opacity="${b.name ? 0.45 : 0.9}" stroke="${ink}" stroke-width="1"/>`;
      if (x1 - x0 > 26) o += `<text x="${(x0 + x1) / 2}" y="${Y(b.roof) + 12}" text-anchor="middle" font-size="9.5" fill="${ink}" ${F}>${b.n}</text>`;
    });
    let path = '', first = true;
    s.forEach(p => { if (p.h !== p.h) { first = true; return; } path += `${first ? 'M' : 'L'}${X(p.d).toFixed(1)},${Y(p.h).toFixed(1)} `; first = false; });
    const fill = `M${X(ok[0].d)},${mt + ph} ` + ok.map(p => `L${X(p.d).toFixed(1)},${Y(p.h).toFixed(1)}`).join(' ') + ` L${X(ok[ok.length - 1].d)},${mt + ph} Z`;
    o += `<path d="${fill}" fill="${board}" opacity=".35"/>`;
    o += `<path d="${path}" fill="none" stroke="${ink}" stroke-width="2"/>`;
    const mk = (p, text, col) => p && p.h === p.h ? `<line x1="${X(p.d)}" x2="${X(p.d)}" y1="${Y(p.h) - 4}" y2="${Y(p.h) - 22}" stroke="${col}" stroke-width="1.5"/><text x="${X(p.d) + 4}" y="${Y(p.h) - 24}" font-size="10.5" font-weight="600" fill="${col}" ${F}>${text}</text>` : '';
    const inSite = s.filter(p => G.inPoly(p.x, p.y, SITE) && p.h === p.h);
    if (inSite.length) {
      const a = inSite[0], b = inSite[inSite.length - 1];
      o += `<rect x="${X(a.d)}" y="${mt}" width="${Math.max(2, X(b.d) - X(a.d))}" height="${ph}" fill="${css('--gold')}" opacity=".14"/>`;
      o += mk(inSite[Math.floor(inSite.length / 2)], 'REG-1 site', ink);
    }
    // street crossings
    const seen = new Set();
    ROADS.forEach(r => { const n = r.local || r.name; if (!n || seen.has(n) || /service|footway|residential|path/.test(n)) return;
      for (const p of s) { if (r.pts.some((q, i) => i && segDist(p, r.pts[i - 1], q) < 3)) { seen.add(n); o += mk(p, n, css('--accent')); break; } } });
    o += `<text x="${ml}" y="${mt - 5}" font-size="11" font-weight="600" fill="${cut}" ${F}>A</text><text x="${ml + pw}" y="${mt - 5}" text-anchor="end" font-size="11" font-weight="600" fill="${cut}" ${F}>B</text>`;
    o += `<text x="${ml + pw}" y="${VH - 2}" text-anchor="end" font-size="10" fill="${mut}" ${F}>${ex === 1 ? 'true scale' : 'vertical ×' + ex} · levels in m OD · buildings to roof level (lidar)</text>`;
    svg.setAttribute('viewBox', `0 0 ${VW} ${VH}`); svg.innerHTML = o;
  }
  function segDist(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p.x - (a[0] + t * dx), p.y - (a[1] + t * dy)); }

  // ================= 05 STREET ELEVATION =================
  // Buildings along the north side of Teeling Street, drawn as a street elevation from the data: ground line, eaves unknown, roof level.
  function streetElevation() {
    const svg = $('streetSvg'); if (!svg) return;
    const ts = road('Teeling Street').flatMap(r => r.pts);
    if (ts.length < 2) return;
    ts.sort((a, b) => a[0] - b[0]);
    // project onto the street polyline: chainage and offset (north side = left of west→east)
    const segs = []; let ch = 0;
    for (let i = 1; i < ts.length; i++) { const a = ts[i - 1], b = ts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) continue; segs.push({ a, b, L, c0: ch }); ch += L; }
    const proj = ([x, y]) => { let best = null; segs.forEach(sg => { const dx = sg.b[0] - sg.a[0], dy = sg.b[1] - sg.a[1], t = Math.max(0, Math.min(1, ((x - sg.a[0]) * dx + (y - sg.a[1]) * dy) / (sg.L * sg.L))); const px = sg.a[0] + t * dx, py = sg.a[1] + t * dy, d = Math.hypot(x - px, y - py), side = Math.sign(dx * (y - sg.a[1]) - dy * (x - sg.a[0])); if (!best || d < best.d) best = { d, c: sg.c0 + t * sg.L, side }; }); return best; };
    const side = $('streetSide')?.value === 'south' ? -1 : 1;
    const fronts = BLD.map(b => { const ps = b.pts.map(proj); const near = Math.min(...ps.map(p => p.d)); const sd = proj(b.c).side; return { b, near, sd, c0: Math.min(...ps.map(p => p.c)), c1: Math.max(...ps.map(p => p.c)) }; })
      .filter(f => f.sd === side && f.near * M2R < 16 && f.c1 > f.c0);
    if (!fronts.length) { svg.innerHTML = ''; return; }
    const front = Math.min(...fronts.map(f => f.near)) * M2R;
    const total = ch * M2R;
    let lo = 1e9, hi = -1e9; fronts.forEach(f => { lo = Math.min(lo, f.b.g); hi = Math.max(hi, f.b.roof); });
    const gl = []; for (let c = 0; c <= ch; c += 5) { const sg = segs.find(q => c >= q.c0 && c <= q.c0 + q.L) || segs[segs.length - 1]; const t = (c - sg.c0) / sg.L; const h = height(sg.a[0] + (sg.b[0] - sg.a[0]) * t, sg.a[1] + (sg.b[1] - sg.a[1]) * t); gl.push([c * M2R, h]); lo = Math.min(lo, h); }
    lo = Math.floor(lo - 1); hi = Math.ceil(hi + 1);
    const ml = 44, mr = 12, mt = 14, mb = 30, VW = 1100, sx = (VW - ml - mr) / total, sy = sx;      // true scale
    const ph = (hi - lo) * sy, VH = Math.round(ph + mt + mb);
    const X = c => ml + (side > 0 ? c : total - c) * sx, Y = h => mt + (hi - h) * sy;
    const ink = css('--ink'), mut = css('--muted'), rule = css('--rule'), F = 'font-family="IBM Plex Mono, ui-monospace, monospace"';
    let o = '';
    for (let h = Math.ceil(lo); h <= hi; h += 2) o += `<line x1="${ml}" x2="${VW - mr}" y1="${Y(h)}" y2="${Y(h)}" stroke="${rule}" stroke-width=".5"/><text x="${ml - 5}" y="${Y(h) + 3.5}" text-anchor="end" font-size="10" fill="${mut}" ${F}>${h}</text>`;
    fronts.sort((a, b) => b.near - a.near).forEach(f => {
      const x0 = X(f.c0 * M2R), x1 = X(f.c1 * M2R), xa = Math.min(x0, x1), w = Math.abs(x1 - x0);
      const back = f.near * M2R > 11.5;
      o += `<rect x="${xa}" y="${Y(f.b.roof)}" width="${w}" height="${Y(f.b.g - 0.3) - Y(f.b.roof)}" fill="${f.b.name ? css('--gold') : back ? css('--sheet-b') : css('--sheet-top')}" fill-opacity="${back ? 0.6 : 0.95}" stroke="${ink}" stroke-width="${back ? 0.5 : 1}"/>`;
      if (w > 22 && !back) o += `<text x="${xa + w / 2}" y="${Y(f.b.roof) + 12}" text-anchor="middle" font-size="9.5" fill="${ink}" ${F}>${f.b.n}</text>`;
    });
    o += `<path d="${gl.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(' ')}" fill="none" stroke="${ink}" stroke-width="2"/>`;
    for (let c = 0; c <= total; c += 20) o += `<text x="${X(c)}" y="${mt + ph + 16}" text-anchor="middle" font-size="10" fill="${mut}" ${F}>${c} m</text>`;
    o += `<text x="${ml}" y="${VH - 2}" font-size="10" fill="${mut}" ${F}>${side > 0 ? 'West ← → East' : 'East ← → West'} · true scale · levels m OD · roof levels from the 2011 lidar, no roof pitches</text>`;
    svg.setAttribute('viewBox', `0 0 ${VW} ${VH}`); svg.innerHTML = o;
  }
  $('streetSide')?.addEventListener('change', streetElevation);

  // ================= 06 WATER =================
  const wp = Plan($('waterPlan'));
  wp.draw = () => {
    const P = wp, c = P.ctx;
    P.base({ contourAlpha: 0.55, labels: false, shadeAlpha: 0.6, buildingAlpha: 0.55 });
    P.roads(0.6); P.site(false);
    c.strokeStyle = css('--water'); c.fillStyle = css('--water'); c.lineWidth = 1.3;
    const step = 40;
    for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) {
      if (G.buildingAt(x, y)) continue;
      const h = height(x, y), hx = height(x + 5, y) - height(x - 5, y), hy = height(x, y + 5) - height(x, y - 5);
      if (!(h === h && hx === hx && hy === hy)) continue;
      const gx = -hx / (10 * M2R), gy = -hy / (10 * M2R), mg = Math.hypot(gx, gy);
      if (mg < 0.008) continue;
      const L = Math.min(1, mg / 0.2) * 26 + 6, ux = gx / mg, uy = gy / mg;
      const x0 = P.X(x - ux * L / 2), y0 = P.Y(y - uy * L / 2), x1 = P.X(x + ux * L / 2), y1 = P.Y(y + uy * L / 2);
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      const a = Math.atan2(y1 - y0, x1 - x0); c.beginPath(); c.moveTo(x1, y1);
      c.lineTo(x1 - 5 * Math.cos(a - 0.5), y1 - 5 * Math.sin(a - 0.5)); c.lineTo(x1 - 5 * Math.cos(a + 0.5), y1 - 5 * Math.sin(a + 0.5)); c.closePath(); c.fill();
    }
    P.north(); P.scalebar();
  };
  plans.push(wp);

  // ================= 08 QUIZ =================
  const Q = [
    { q: 'On the Ballymote plan, the contours behind Tubbercurry Road are bunched into a narrow band. What does that tell you?', o: ['A steep bank', 'A level terrace', 'A stream running along the road'], a: 0, w: 'Close lines mean steep ground. Here about 6 m of height is packed into 10–15 m.' },
    { q: 'Teeling Street rises about 1.8 m over the 79 m from the junction to Lord Edward Street. What gradient is that?', o: ['About 1:18', 'About 1:44', 'About 1:79'], a: 1, w: '79 ÷ 1.8 ≈ 44, so 1:44. Flatter than 1:20, so TGD M calls it gently sloped.' },
    { q: 'A 1:200 drawing has 0.5 m contours. Two neighbouring lines are 50 mm apart. What is the gradient?', o: ['1:10', '1:20', '1:50'], a: 1, w: '50 mm at 1:200 is 10 m on the ground. Rising 0.5 m over 10 m is 1:20, the limit of "gently sloped".' },
    { q: 'You draw a new level ground floor on the REG-1 site. How do you show the ground as it was?', o: ['Existing contours dashed, proposed contours solid', 'Delete the old contours under the building', 'Colour the old contours red'], a: 0, w: 'Both stay on the drawing so anyone can read what was cut and filled.' },
    { q: 'Rain falls on Lord Edward Street. Where does the surface water head?', o: ['Uphill to the north-east', 'Downhill, square to the contours, towards Teeling Street and the low ground in the west', 'Nowhere: streets are level'], a: 1, w: 'Water takes the steepest route down, crossing the contours at right angles, until a gully or drain takes it.' },
  ];
  const quiz = $('quiz'); let score = 0, answered = 0;
  quiz.innerHTML = Q.map((x, i) => `<div class="q" data-i="${i}"><p>${i + 1}. ${x.q}</p><div class="opts">${x.o.map((t, j) => `<button type="button" data-j="${j}">${t}</button>`).join('')}</div><div class="why" hidden></div></div>`).join('');
  quiz.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const box = b.closest('.q'); if (box.dataset.done) return;
    const x = Q[+box.dataset.i], j = +b.dataset.j; box.dataset.done = 1; answered++;
    box.querySelectorAll('button').forEach(btn => { const k = +btn.dataset.j; if (k === x.a) btn.dataset.r = 'right'; else if (k === j) btn.dataset.r = 'wrong'; });
    if (j === x.a) score++;
    const why = box.querySelector('.why'); why.textContent = (j === x.a ? 'Correct. ' : 'Not quite. ') + x.w; why.hidden = false;
    $('score').textContent = `${score} of ${answered} correct so far.`;
  });

  // ---------- boot
  const onTheme = () => { render3d(); redrawAll(); section(); streetElevation(); };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', onTheme);
  new MutationObserver(onTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  let rt; new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => { redrawAll(); }, 80); }).observe(document.querySelector('main'));
  if (document.fonts) document.fonts.ready.then(redrawAll);
  redrawAll(); update(); streetElevation();
})();
