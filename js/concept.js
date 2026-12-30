/* Project 2, Stage 4 · Concept and site strategy (concept.html). Part of the removable concept page:
   concept.html, css/concept.css, js/concept.js. Uses js/plan.js for the survey and vendor/jspdf for the PDFs.
   Everything a student types stays in this browser (localStorage 'ballymote-concept'). */
(function () {
  'use strict';
  if (!document.getElementById('tIdea')) return;   // page locked for students: nothing to run
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KEY = 'ballymote-concept';
  const S = { idea: '', heads: [], ans: {}, name: '', title: '', under: 'site', prompt: true, intent: {} };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); if (!S.name) S.name = localStorage.getItem('sitekit-name') || ''; } catch (e) { }
  let saveT = 0;
  const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); if (S.name) localStorage.setItem('sitekit-name', S.name); } catch (e) { } }, 250); };

  // ---------- dates (set in concept.html, window.STAGE2)
  const D = window.STAGE2 || {};
  document.querySelectorAll('[data-date]').forEach(dd => {
    const d = D[dd.dataset.date] || {};
    const when = d.date ? new Date(d.date + 'T12:00:00').toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short' }) : 'To be confirmed';
    dd.innerHTML = esc(when) + (d.note ? '<small>' + esc(d.note) + '</small>' : '');
  });

  // ---------- links that only exist on one of the two sites (e.g. the exhibition's maps and sounds)
  const exists = {};
  const check = f => exists[f] || (exists[f] = fetch(f, { method: 'HEAD', cache: 'no-store' }).then(r => r.ok).catch(() => false));
  const pruneLinks = () => document.querySelectorAll('[data-if]').forEach(a => { a.hidden = true; check(a.dataset.if).then(ok => { a.hidden = !ok; }); });

  // ---------- the brief's design decisions, tied to the site
  const T = {
    contours: ['contours.html', 'Contours'], slope: ['contours.html#measure', 'Slope and levels'], street: ['contours.html#street', 'Street elevation'], game: ['contour-game.html', 'Plan to section'],
    sun: ['sun.html#sun', 'Sun and shadow'], aspect: ['sun.html#draw', 'Aspect and shade'], micro: ['sun.html#micro', 'Microclimate'], climate: ['sun.html#climate', 'Wind and rain'],
    model: ['model.html', 'Your model'], kit: ['kit.html', 'Group context model'], prec: ['#precedents', 'Precedents'], stage3: ['precedents.html', 'Stage 3 precedents', 'precedents.html'], story: ['#story', 'Story and place'],
    brief: ['index.html#stage2', 'Stage 2 analysis'], sdgs: ['index.html#sdgs', 'SDGs'], data: ['lidar.html', 'About the data'], design: ['design.html#brief', 'Schedule of accommodation']
  };
  // Organisational, Experiential, Formal (brief 2.2.2). Rhythm is listed under both Organisational and Formal; it appears once here.
  const GROUPS = [
    ['Organisational', 'How the home, the community space and the market are reached, placed and put together on the site and the street.'],
    ['Experiential', 'What people feel there: touch, light, sound, sight, smell and outlook, from the street and from inside.'],
    ['Formal', 'The shape, mass, structure, movement, scale and material of the buildings, and what they give back to the street and the environment.']
  ];
  const HEADS = [
    ['Approach', 'How do people arrive: along Teeling Street, from Abbey Terrace, from the train? What do they see of the site first, and what is kept back?', ['street', 'contours', 'kit'], 0],
    ['Siting', 'Where does each part sit on the site, and why there: the market on the street, the home behind, or the other way round?', ['contours', 'aspect', 'model'], 0],
    ['Sequence', 'In what order are spaces met, from the public street to the market, the community hall, the family home and its private garden?', ['slope', 'contours'], 0],
    ['Composition', 'How do the parts relate: around a yard, along the street, stacked over three levels, stepped?', ['prec', 'stage3'], 0],
    ['Rhythm', 'What repeats on Teeling Street, like plot widths, doors, windows and roofs, and what repeats in your design?', ['street', 'prec'], 0],
    ['Threshold', 'Where does the street become the market, public become shared, shared become private home?', ['micro', 'street'], 0],
    ['Interpretation of the brief', 'How does your idea read the brief: a multigenerational home for a displaced family, a community outreach space, a farmers market? What does it make of living together?', ['design', 'brief'], 0],
    ['Haptic texture', 'What will hands and feet touch, from the stone wall on the street to the handrail at home, and what should it feel like?', ['street', 'story'], 1],
    ['Light', 'Where is the sun when the market trades and when the family eats? Which neighbours shade the site, and when?', ['sun', 'aspect'], 1],
    ['Acoustic', 'The junction, the mart days, the school run: where is it loud, where quiet? What should the home be shielded from, and what should the market share?', ['micro'], 1],
    ['Sight', 'What should people see from inside and from the street: the friary, the church spire, the street, each other? What is framed, screened or overlooked?', ['street', 'kit'], 1],
    ['Scent', 'A farmers market, bread, the street after rain, a garden: what does the place smell like, and where?', ['micro'], 1],
    ['Aspect', 'Which way does each space face, and which way should the home, the hall and the market open?', ['aspect', 'sun', 'climate'], 1],
    ['Form', 'What shape follows from the idea, from the corner site and from the ground it sits on?', ['contours', 'prec'], 2],
    ['Massing', 'How big is it next to the terrace on Teeling Street, Loftus Hall and the friary? Three storeys where?', ['street', 'kit'], 2],
    ['Structure', 'What holds it up, and does the structure say the idea?', ['prec', 'stage3'], 2],
    ['Circulation', 'How do people move through and up it: stairs, ramps, a lift, the routes across the market, step-free from the street?', ['slope', 'contours'], 2],
    ['Scale', 'What is at the scale of a child, a grandparent, a family, a community of twenty, and the street?', ['model', 'street'], 2],
    ['Materiality', 'What is it made of, and why: from the town, from the ACA, from what the idea needs?', ['street', 'story'], 2],
    ['Benefit to the environment', 'Renewable energy, passive heating and ventilation, rainwater, biodiversity: what does the scheme give back (SDGs 7, 11, 13, 15)?', ['sun', 'climate', 'sdgs'], 2]
  ];
  S.heads = (S.heads || []).filter(h => HEADS.some(x => x[0] === h));   // drop headings from the earlier brief
  const qOf = h => (HEADS.find(x => x[0] === h) || [])[1] || '';
  const toolLink = k => { const t = T[k]; return t ? '<a href="' + t[0] + '"' + (t[2] ? ' data-if="' + t[2] + '"' : '') + '>' + esc(t[1]) + ' →</a>' : ''; };

  function renderHeads() {
    $('headGrid').innerHTML = GROUPS.map(([g, gn], gi) => '<div class="c2-group"><h3>' + esc(g) + '</h3><p class="small">' + esc(gn) + '</p></div>' + HEADS.filter(x => x[3] === gi).map(([h, q, tools]) => {
      const on = S.heads.includes(h);
      return '<article class="c2-head' + (on ? ' on' : '') + '" data-h="' + esc(h) + '"><div class="top"><b>' + esc(h) + '</b><button type="button" aria-pressed="' + on + '">' + (on ? 'Chosen' : 'Choose') + '</button></div><p>' + esc(q) + '</p><div class="go">' + tools.map(toolLink).join('') + '</div></article>';
    }).join('')).join('');
    $('tChips').innerHTML = HEADS.map(([h]) => '<button type="button" data-h="' + esc(h) + '" aria-pressed="' + S.heads.includes(h) + '">' + esc(h) + '</button>').join('');
    const n = S.heads.length;
    $('headCount').textContent = n ? n + ' chosen: ' + S.heads.join(', ') + (n < 6 ? '. Choose at least ' + (6 - n) + ' more for your six parti diagrams.' : '.') : 'None chosen yet. Choose at least six.';
    $('sHeads').textContent = n ? n + ' heading' + (n > 1 ? 's' : '') + ' chosen in section 05, so ' + Math.max(1, Math.ceil(n / 6)) + ' sheet' + (Math.ceil(n / 6) > 1 ? 's' : '') + '.' + (n < 6 ? ' Empty frames get a blank heading to fill in.' : '') : 'No headings chosen yet: the frames get blank headings to fill in. Choose headings in section 05.';
    pruneLinks();
  }
  const toggleHead = h => { const i = S.heads.indexOf(h); if (i < 0) S.heads.push(h); else S.heads.splice(i, 1); S.heads.sort((a, b) => HEADS.findIndex(x => x[0] === a) - HEADS.findIndex(x => x[0] === b)); save(); renderHeads(); verdict(); drawPreview(); };
  document.addEventListener('click', e => { const b = e.target.closest('#headGrid button, #tChips button'); if (b) toggleHead(b.closest('[data-h]').dataset.h); });

  // ---------- is it a concept?
  const QS = [
    ['site', 'Did it start from something you found in Ballymote in Stage 2?', true, 'Go back to your Stage 2 work: your views, your site analysis, your dossier. An idea that could sit anywhere usually ends up as a style.'],
    ['draw', 'Could you draw it in about ten lines, without detail?', true, 'Simplify. Try drawing it in thirty seconds with a thick pen. Whatever survives is the parti.'],
    ['more', 'Is it more than a shape, a material or a style?', true, 'A shape or material can serve the idea, but ask why: the answer to "why" is closer to your concept.'],
    ['here', 'Would it lose its meaning on a different site?', true, 'If it would work just as well in a city car park, tie it to something particular here: the water, the slope, the ruin, the valley.'],
    ['read', 'Could a visitor sense it without a sign explaining it?', true, 'Good projects are legible. Ask what someone would feel, not what you would tell them.']
  ];
  $('tQs').innerHTML = QS.map(([k, q]) => '<li data-k="' + k + '"><span>' + esc(q) + '</span><div class="yn"><button type="button" data-v="1">Yes</button><button type="button" data-v="0">No</button></div></li>').join('');
  $('tQs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const k = b.closest('li').dataset.k; S.ans[k] = S.ans[k] === +b.dataset.v ? undefined : +b.dataset.v; save(); verdict(); });
  $('tIdea').value = S.idea;
  $('tIdea').oninput = e => { S.idea = e.target.value; save(); verdict(); syncIdea(); };
  function verdict() {
    document.querySelectorAll('#tQs li').forEach(li => li.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', S.ans[li.dataset.k] === +b.dataset.v)));
    const words = S.idea.trim() ? S.idea.trim().split(/\s+/).length : 0, items = [];
    items.push(words === 0 ? ['todo', 'Write your idea in one sentence first.'] : words > 40 ? ['todo', 'Your sentence is ' + words + ' words. A concept usually fits in under 30. What can you cut?'] : ['ok', 'Your idea fits in one sentence.']);
    items.push(S.heads.length >= 3 ? ['ok', 'It decides ' + S.heads.length + ' headings. A strong idea makes several decisions at once.'] : ['todo', 'Tap the headings it decides. If it decides fewer than three, it may be a theme rather than a concept.']);
    QS.forEach(([k, q, good, advice]) => { if (S.ans[k] === undefined) items.push(['todo', 'Answer: ' + q]); else items.push(!!S.ans[k] === good ? ['ok', q.replace(/\?$/, '') + ': yes.'] : ['todo', advice]); });
    const ok = items.filter(i => i[0] === 'ok').length, tot = items.length;
    const head = ok === tot ? 'This is working as a concept.' : ok >= tot - 2 ? 'Nearly there.' : words ? 'Keep developing it.' : 'Start with a sentence.';
    $('tVerdict').innerHTML = '<h3>' + head + '</h3><div class="c2-meter"><i style="width:' + Math.round(100 * ok / tot) + '%"></i></div><ul>' + items.map(([c, t]) => '<li class="' + c + '">' + esc(t) + '</li>').join('') + '</ul><p class="small" style="margin-top:10px">This is a prompt for thinking, not a mark. Bring it to your tutor.</p>';
  }

  // ---------- parti sheets: survey underlay
  let G = null, Glo = 0, Ghi = 0;
  const gP = (window.loadTown ? window.loadTown() : Promise.resolve(null)).then(g => {
    G = g;
    if (g) { Glo = Infinity; Ghi = -Infinity; for (const v of g.Hm) if (v === v) { if (v < Glo) Glo = v; if (v > Ghi) Ghi = v; } }
    return g;
  }).catch(() => null);
  const VIEWS = {   // model mm at 1:200 (x east, y north) and paper scale
    site: { x: 0, y: 0, w: 1500, h: 1000, scale: 2000, bar: 50, note: 'The whole model area at 1:2000, contours every 1 m, buildings and the REG-1 site.' },
    mill: { x: 300, y: 450, w: 600, h: 550, scale: 1000, bar: 20, note: 'The REG-1 site and its neighbours at 1:1000, contours every 1 m.' },
    outline: { x: 0, y: 0, w: 1500, h: 1000, scale: 2000, bar: 50, outline: true, note: 'Only the buildings, streets and the site at 1:2000: draw your own ideas over the town.' },
    none: { note: 'Empty frames.' }
  };
  const paperMm = v => [v.w * 200 / v.scale, v.h * 200 / v.scale];   // model mm at 1:200 -> paper mm at 1:scale
  const underCache = {};
  function underlay(kind, res) {   // a canvas of the survey for this view, res px per paper mm
    const v = VIEWS[kind], k = kind + res;
    if (underCache[k]) return underCache[k];
    const [pw, ph] = paperMm(v), c = document.createElement('canvas');
    c.width = Math.round(pw * res); c.height = Math.round(ph * res);
    const x = c.getContext('2d'), s = c.width / v.w;
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    const X = mx => (mx - v.x) * s, Y = my => (v.y + v.h - my) * s;
    x.lineCap = 'round'; x.lineJoin = 'round';
    if (!v.outline && G) {
      for (let L = Math.ceil(Glo); L <= Ghi; L += 1) {
        const seg = G.contour(L), idx = L % 5 === 0;
        x.strokeStyle = idx ? '#8f8f8f' : '#bdbdbd'; x.lineWidth = (idx ? 0.28 : 0.16) * res;
        x.beginPath();
        for (let i = 0; i < seg.length; i += 4) { x.moveTo(X(seg[i]), Y(seg[i + 1])); x.lineTo(X(seg[i + 2]), Y(seg[i + 3])); }
        x.stroke();
      }
    }
    if (G) {
      const line = (pts, col, w, dash) => { x.strokeStyle = col; x.lineWidth = w * res; x.setLineDash(dash ? dash.map(d => d * res) : []); x.beginPath(); pts.forEach(([a, b], i) => i ? x.lineTo(X(a), Y(b)) : x.moveTo(X(a), Y(b))); x.stroke(); };
      (G.ROADS || []).forEach(r => line(r.pts, '#b0b0b0', 0.3, [2, 1.2]));
      x.setLineDash([]); x.fillStyle = '#eeeeee'; x.strokeStyle = '#9a9a9a'; x.lineWidth = 0.22 * res;
      (G.BLD || []).forEach(b => { x.beginPath(); b.pts.forEach(([a, c], i) => i ? x.lineTo(X(a), Y(c)) : x.moveTo(X(a), Y(c))); x.closePath(); x.fill(); x.stroke(); });
      if (G.SITE) { x.strokeStyle = '#c0432a'; x.lineWidth = 0.4 * res; x.setLineDash([1.6 * res, 0.8 * res]); x.beginPath(); G.SITE.forEach(([a, c], i) => i ? x.lineTo(X(a), Y(c)) : x.moveTo(X(a), Y(c))); x.closePath(); x.stroke(); x.setLineDash([]); }
    }
    x.setLineDash([]); x.strokeStyle = '#c8c8c8'; x.lineWidth = 0.2 * res; x.strokeRect(0, 0, c.width, c.height);
    return (underCache[k] = c);
  }

  // ---------- parti sheets: layout (paper mm, A2 landscape 594 x 420)
  const A2 = { w: 594, h: 420, m: 12, tb: 20, gap: 8 };
  function sheets() {
    const n = Math.max(6, Math.ceil(S.heads.length / 6) * 6), out = [];
    for (let s = 0; s < n / 6; s++) {
      const fr = [], fw = (A2.w - 2 * A2.m - 2 * A2.gap) / 3, fh = (A2.h - 2 * A2.m - A2.tb - A2.gap - 4) / 2;
      for (let i = 0; i < 6; i++) {
        const h = S.heads[s * 6 + i] || '';
        fr.push({ x: A2.m + (i % 3) * (fw + A2.gap), y: A2.m + Math.floor(i / 3) * (fh + A2.gap), w: fw, h: fh, n: s * 6 + i + 1, head: h, q: h && S.prompt ? qOf(h) : '' });
      }
      out.push(fr);
    }
    return out;
  }
  function frameInner(f, v) {   // where the underlay sits inside a frame
    const [pw, ph] = paperMm(v), top = f.y + 26, avail = f.h - 26 - 8;
    return { x: f.x + (f.w - pw) / 2, y: top + Math.max(0, (avail - ph) / 2), w: pw, h: ph };
  }

  function drawPreview() {
    const cv = $('sPreview'); if (!cv) return; const x = cv.getContext('2d'), k = cv.width / A2.w, fr = sheets()[0], v = VIEWS[S.under];
    x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height);
    x.strokeStyle = '#222'; x.lineWidth = 0.35 * k * 2;
    fr.forEach(f => {
      x.strokeStyle = '#333'; x.lineWidth = 1; x.strokeRect(f.x * k, f.y * k, f.w * k, f.h * k);
      x.fillStyle = '#c0432a'; x.font = '700 ' + (5 * k) + 'px Archivo, sans-serif'; x.fillText(String(f.n).padStart(2, '0'), (f.x + 4) * k, (f.y + 8) * k);
      x.fillStyle = '#1d2120'; x.fillText(f.head ? f.head.toUpperCase() : 'HEADING: ______________', (f.x + 14) * k, (f.y + 8) * k);
      if (f.q) { x.fillStyle = '#777'; x.font = (3 * k) + 'px Archivo, sans-serif'; wrapCanvas(x, f.q, (f.x + 14) * k, (f.y + 13) * k, (f.w - 18) * k, 3.8 * k, 3); }
      if (v.w && G) { const r = frameInner(f, v); x.drawImage(underlay(S.under, 2), r.x * k, r.y * k, r.w * k, r.h * k); }
    });
    const ty = A2.h - A2.m - A2.tb;
    x.strokeStyle = '#333'; x.strokeRect(A2.m * k, ty * k, (A2.w - 2 * A2.m) * k, A2.tb * k);
    x.fillStyle = '#1d2120'; x.font = '700 ' + (5 * k) + 'px Archivo, sans-serif'; x.fillText('PARTI DIAGRAMS' + (S.title ? ' · ' + S.title.toUpperCase() : ''), (A2.m + 4) * k, (ty + 9) * k);
    x.font = (3.4 * k) + 'px Archivo, sans-serif'; x.fillStyle = '#555'; x.fillText((S.name || 'Your name') + ' · Project 2 Stage 4 · concept and site strategy', (A2.m + 4) * k, (ty + 15) * k);
    if (!G && v.w) { x.fillStyle = '#c0432a'; x.font = (5 * k) + 'px Archivo, sans-serif'; x.fillText('Loading the survey…', 30 * k, 60 * k); }
    $('underNote').textContent = v.note;
  }
  function wrapCanvas(x, t, X, Y, w, lh, max) {
    const words = t.split(' '); let line = '', n = 0;
    for (const wd of words) { const tst = line ? line + ' ' + wd : wd; if (x.measureText(tst).width > w && line) { x.fillText(line, X, Y + n * lh); line = wd; if (++n >= max) return; } else line = tst; }
    if (line) x.fillText(line, X, Y + n * lh);
  }

  // ---------- PDF helpers
  const pdfOk = () => { if (window.jspdf) return true; status('The PDF maker didn’t load. Reload the page and try again.', true); return false; };
  const status = (t, err) => { $('sStatus').textContent = t; $('sStatus').className = 'status small' + (err ? ' err' : ''); };
  const fileName = s => (S.name ? S.name.trim().replace(/\s+/g, '_').replace(/[^\w-]/g, '') + '_' : '') + 'ballymote_' + s + '.pdf';
  function north(doc, cx, cy, r) {
    doc.setDrawColor(60); doc.setLineWidth(0.25); doc.circle(cx, cy, r);
    doc.setFillColor(40); doc.triangle(cx, cy - r * 0.85, cx - r * 0.35, cy + r * 0.5, cx + r * 0.35, cy + r * 0.5, 'F');
    doc.setFontSize(6); doc.setTextColor(60); doc.text('N', cx, cy - r - 1.2, { align: 'center' });
  }
  function scaleBar(doc, x, y, v) {
    const len = v.bar * 1000 / v.scale;   // paper mm
    doc.setDrawColor(90); doc.setLineWidth(0.25); doc.line(x, y, x + len, y); doc.line(x, y - 1, x, y + 1); doc.line(x + len / 2, y - 0.7, x + len / 2, y + 0.7); doc.line(x + len, y - 1, x + len, y + 1);
    doc.setFontSize(6); doc.setTextColor(90); doc.text('0', x, y + 3.5, { align: 'center' }); doc.text(v.bar + ' m', x + len, y + 3.5, { align: 'center' }); doc.text('1:' + v.scale, x + len + 4, y + 1);
  }

  $('dlSheets').onclick = async () => {
    if (!pdfOk()) return;
    const v = VIEWS[S.under];
    if (v.w) { status('Preparing the survey…'); await gP; if (!G) { status('The survey didn’t load, so the frames will be blank. Open the page from the website, not a saved copy.', true); } }
    const { jsPDF } = window.jspdf, doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a2' }), all = sheets();
    const img = v.w && G ? underlay(S.under, 12).toDataURL('image/png') : null;
    all.forEach((fr, si) => {
      if (si) doc.addPage('a2', 'landscape');
      fr.forEach(f => {
        doc.setDrawColor(40); doc.setLineWidth(0.35); doc.rect(f.x, f.y, f.w, f.h);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(192, 67, 42); doc.text(String(f.n).padStart(2, '0'), f.x + 4, f.y + 8);
        doc.setTextColor(29, 33, 32); doc.text(f.head ? f.head.toUpperCase() : 'HEADING: ____________________', f.x + 14, f.y + 8);
        if (f.q) { doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(110); doc.text(doc.splitTextToSize(f.q, f.w - 18).slice(0, 3), f.x + 14, f.y + 13.5, { lineHeightFactor: 1.25 }); }
        if (img) {
          const r = frameInner(f, v);
          doc.addImage(img, 'PNG', r.x, r.y, r.w, r.h, 'under-' + S.under, 'FAST');
          north(doc, f.x + f.w - 8, f.y + 9, 3.2);
          scaleBar(doc, r.x, Math.min(r.y + r.h + 4, f.y + f.h - 3), v);
        }
      });
      const ty = A2.h - A2.m - A2.tb, tw = A2.w - 2 * A2.m;
      doc.setDrawColor(40); doc.setLineWidth(0.35); doc.rect(A2.m, ty, tw, A2.tb);
      doc.line(A2.m + tw * 0.62, ty, A2.m + tw * 0.62, ty + A2.tb); doc.line(A2.m + tw * 0.86, ty, A2.m + tw * 0.86, ty + A2.tb);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(29, 33, 32);
      doc.text('PARTI DIAGRAMS' + (S.title ? '  ·  ' + S.title.toUpperCase() : ''), A2.m + 5, ty + 8.5);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(90);
      doc.text((S.name || '') + (S.name ? '  ·  ' : '') + 'Project 2, Stage 4: Concept and site strategy  ·  Comm[unity] Spaces: Bridging the Void', A2.m + 5, ty + 15);
      doc.text(['REG-1 site, Abbey Terrace / Teeling Street, Ballymote, Co. Sligo', 'ARCT06004 · ATU Sligo · Department of Architecture'], A2.m + tw * 0.62 + 4, ty + 8);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(29, 33, 32); doc.text('Sheet ' + (si + 1) + ' of ' + all.length, A2.m + tw * 0.86 + 4, ty + 8.5);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(110); doc.text(v.w ? 'Survey: ATU drone lidar, 2025' : 'A2 landscape', A2.m + tw * 0.86 + 4, ty + 14.5);
    });
    doc.save(fileName('parti_sheets_A2'));
    status('Downloaded ' + all.length + ' A2 sheet' + (all.length > 1 ? 's' : '') + '. Print at 100% (actual size) for the scales to be true.');
  };

  $('sName').value = S.name; $('sTitle').value = S.title; $('sPrompt').checked = S.prompt !== false;
  $('sName').oninput = e => { S.name = e.target.value; save(); drawPreview(); };
  $('sTitle').oninput = e => { S.title = e.target.value; save(); drawPreview(); };
  $('sPrompt').onchange = e => { S.prompt = e.target.checked; save(); drawPreview(); };
  document.querySelectorAll('[data-under]').forEach(b => b.onclick = () => { S.under = b.dataset.under; save(); syncUnder(); drawPreview(); });
  const syncUnder = () => document.querySelectorAll('[data-under]').forEach(b => b.setAttribute('aria-pressed', b.dataset.under === S.under));

  // ---------- architectural intent
  const FIELDS = [
    ['title', 'Title', 'The name of your concept. Short and memorable.', 1],
    ['idea', 'The idea', 'Your concept in one or two sentences. This starts from what you wrote in section 04.', 3],
    ['place', 'Site and identity', 'How does the idea build a balanced relationship with the identity of this setting: the surrounding urban fabric and the broader cultural context? Where does each part sit on the REG-1 site, and why? How does it respond to Teeling Street and Abbey Terrace, the ACA, the friary, the slope, the sun and the weather?', 6],
    ['type', 'Home and community', 'How does it make a home for a displaced family of six over three generations, a community space for ten to twenty people, and a farmers market open to the street? Where is privacy, and where is welcome? How does it bring people together, and how does it work for young and old?', 5],
    ['exp', 'Experience', 'What is the approach and threshold like, from the first distant view to arriving? What will a visitor feel there: light, sound, touch, smell, outlook?', 4],
    ['tech', 'Form and making', 'What form or forms does the idea suggest, and what might they be made of? How do the town, its materials and textures, renewable energy and passive design shape the buildings?', 4],
    ['end', 'Close', 'Optional: one or two sentences on what a visitor will remember of the place after they leave.', 2]
  ];
  $('iFields').innerHTML = FIELDS.map(([k, l, h, r]) => '<div class="c2-field"><label class="lbl" for="i_' + k + '">' + esc(l) + '</label><p class="hint">' + esc(h) + '</p>' + (r === 1 ? '<input type="text" id="i_' + k + '" maxlength="80">' : '<textarea id="i_' + k + '" rows="' + r + '"></textarea>') + '</div>').join('');
  const I = S.intent;
  FIELDS.forEach(([k]) => { const el = $('i_' + k); el.value = I[k] || ''; el.oninput = () => { I[k] = el.value; if (k === 'idea') I.ideaTouched = true; save(); count(); }; });
  function syncIdea() { if (!I.ideaTouched) { I.idea = S.idea; $('i_idea').value = S.idea; count(); } }
  if (!I.idea && S.idea) syncIdea();
  const body = () => FIELDS.filter(([k]) => k !== 'title').map(([k]) => (I[k] || '').trim()).filter(Boolean);
  function count() {
    const w = [I.title || '', ...body()].join(' ').trim().split(/\s+/).filter(Boolean).length;
    $('iWords').textContent = w;
    const f = $('iFit'); f.className = w > 450 ? 'over' : '';
    f.textContent = w === 0 ? '' : w < 200 ? 'room to say more' : w <= 450 ? 'fits one A4 page' : 'probably too long for one A4 page';
  }
  $('iPdf').onclick = () => {
    if (!window.jspdf) { alert('The PDF maker didn’t load. Reload the page.'); return; }
    const paras = body(); if (!paras.length && !I.title) { alert('Write something first.'); return; }
    const { jsPDF } = window.jspdf;
    let size = 11, doc, ok = false;
    for (; size >= 8.5; size -= 0.5) {      // shrink a little to keep it on one page
      doc = new jsPDF({ unit: 'mm', format: 'a4' });
      let y = 22;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(120);
      doc.text('ARCHITECTURAL INTENT  ·  Project 2, Stage 4: Concept and site strategy  ·  ARCT06004', 20, y);
      if (S.name) doc.text(S.name, 190, y, { align: 'right' });
      y += 14; doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.setTextColor(29, 33, 32);
      const tl = doc.splitTextToSize(I.title || 'Untitled', 170); doc.text(tl, 20, y); y += tl.length * 8 + 4;
      doc.setFontSize(size);
      paras.forEach((p, i) => {
        doc.setFont('helvetica', i === 0 && I.idea && p === I.idea.trim() ? 'bold' : 'normal');
        const L = doc.splitTextToSize(p, 170); doc.text(L, 20, y, { lineHeightFactor: 1.4 }); y += L.length * size * 0.3528 * 1.4 + size * 0.45;
      });
      if (y < 280) { ok = true; break; }
    }
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(140); doc.text('REG-1 site, Abbey Terrace / Teeling Street, Ballymote, Co. Sligo', 20, 287);
    doc.save(fileName('architectural_intent_A4'));
    if (!ok) alert('Your intent runs past one A4 page even at a smaller size. Cut it down, then download again.');
  };
  $('iTxt').onclick = () => {
    const t = [(I.title || '').trim(), ...body()].filter(Boolean).join('\n\n') + '\n';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'text/plain' })); a.download = fileName('architectural_intent').replace(/\.pdf$/, '.txt'); a.click();
  };
  $('iClear').onclick = () => { if (!confirm('Clear everything in your intent? This can’t be undone.')) return; FIELDS.forEach(([k]) => { I[k] = ''; $('i_' + k).value = ''; }); I.ideaTouched = false; save(); count(); };

  // ---------- go
  renderHeads(); verdict(); syncUnder(); count(); drawPreview(); pruneLinks();
  gP.then(drawPreview);
})();
