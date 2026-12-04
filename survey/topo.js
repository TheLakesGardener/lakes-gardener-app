// Indicative topo sheet: builds the drawing from LiDAR and OS open data, then writes it for Site Pack, as a DXF and as a PDF.
// Everything is in national grid metres. A shape is { l: layer, p: [[e, n], …], c: closed, w: thick } or { l, t: text, at: [e, n], h: height }.
window.TOPO = (() => {
  const NOTE = 'Indicative desktop survey from Environment Agency LiDAR and Ordnance Survey open data. Not a measured survey. Levels approximate; confirm on site. Does not show underground services, drainage, legal boundaries or tree stem sizes.';
  const CREDIT = '© Environment Agency copyright and/or database right. Contains OS data © Crown copyright and database right.';
  // layer: colour, AutoCAD colour number, name in the legend
  const LAYERS = { DRAWING: ['#9a9a9a', 8, 'Drawing supplied'], ROADS: ['#a8a8a8', 9, 'Road centre lines'], 'ROAD-EDGES': ['#4d4d4d', 8, 'Road edges (approximate width)'], SURFACES: ['#7b3fb0', 190, 'Surfaces (traced)'], CONTOURS: ['#b07a3f', 30, 'Contours'], 'SPOT-LEVELS': ['#333333', 7, 'Spot levels'], BUILDINGS: ['#1b1b1b', 7, 'Buildings'], TREES: ['#3f9b4b', 3, 'Trees (from LiDAR)'], PLANTS: ['#1f7a45', 94, 'Surveyed plants'], WORKS: ['#1769aa', 5, 'Works'], BOUNDARY: ['#d0021b', 1, 'Boundary'], 'CHECK-LEVELS': ['#d000a8', 6, 'Levels to check'], NOTES: ['#333333', 7] };
  const { inside } = LEVELS, hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const toLine = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l)) : 0; return hyp(p, [a[0] + x * t, a[1] + y * t]) };
  const edge = (poly, p) => poly.reduce((m, a, i) => Math.min(m, toLine(p, a, poly[(i + 1) % poly.length])), 1e9);
  const box = pts => [0, 1].map(k => Math.min(...pts.map(p => p[k]))).concat([0, 1].map(k => Math.max(...pts.map(p => p[k]))));
  const circle = (at, r, n = 20) => Array.from({ length: n }, (_, i) => [at[0] + r * Math.cos(i / n * 6.2832), at[1] + r * Math.sin(i / n * 6.2832)]);
  const mid = a => a.sort((x, y) => x - y)[a.length >> 1];
  const sign = v => (v = Math.round(v * 100) / 100, (v > 0 ? '+' : v < 0 ? '-' : '') + Math.abs(v).toFixed(2));

  // The ground: LiDAR, pulled onto any surveyed levels close by. `off` = how far the survey's own datum is from sea level.
  function surface(spots, near) {
    const L = LEVELS.ground, use = (spots || []).filter(s => near(s)).map(s => [s[0], s[1], s[2], L(s)]).filter(s => s[3] != null);
    if (use.length < 5) return { z: L, off: 0, use: [] };
    const typical = mid(use.map(s => s[2] - s[3])), off = Math.abs(typical) > 2 ? typical : 0; use.forEach(s => { s[4] = s[2] - s[3] - off });
    const z = q => {
      const g = L(q); if (g == null) return null;
      let a = 0, b = 0, best = 1e9;
      for (const s of use) { const x = s[0] - q[0], y = s[1] - q[1], d = x * x + y * y, w = 1 / (d + .05) ** 2; if (d < best) best = d; a += w * s[4]; b += w }
      return g + a / b * Math.max(0, Math.min(1, (25 - Math.sqrt(best)) / 10));
    };
    return { z, off, use };
  }

  // Trees: the high points of everything tall that isn't a building
  function trees(list, near, [e0, n0, e1, n1]) {
    e0 = Math.floor(e0 / 2) * 2; n0 = Math.floor(n0 / 2) * 2; const w = Math.ceil((e1 - e0) / 2) + 1, h = Math.ceil((n1 - n0) / 2) + 1, t = new Float32Array(w * h), at = i => [e0 + i % w * 2 + 1, n0 + Math.floor(i / w) * 2 + 1];
    for (let i = 0; i < t.length; i++) { const v = LEVELS.top(at(i)); if (v >= 2.5) { const p = at(i); if (!list.some(b => inside(b, p) || edge(b, p) < 2)) t[i] = v } }
    const order = [...t.keys()].filter(i => t[i]).sort((a, b) => t[b] - t[a] || a - b), mine = new Int32Array(t.length), found = [];
    for (const i of order) {
      const x = i % w, y = Math.floor(i / w), r = t[i] < 8 ? 1 : t[i] < 15 ? 2 : 3; let peak = t[i] >= 3, best = 0;
      for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
        const X = x + a, Y = y + b, j = Y * w + X; if (!a && !b || X < 0 || Y < 0 || X >= w || Y >= h || !mine[j]) continue;
        if (a * a + b * b <= r * r + 1) peak = false;
        if (Math.abs(a) < 2 && Math.abs(b) < 2 && t[i] > found[mine[j] - 1].tall * .3 && (!best || t[j] > t[best])) best = j;
      }
      if (peak) { found.push({ at: at(i), tall: Math.round(t[i] * 10) / 10, n: 1 }); mine[i] = found.length }
      else if (best) { mine[i] = mine[best]; found[mine[i] - 1].n++ }
    }
    // Water comes out perfectly flat in the ground heights; real ground never does. This drops boats and jetties.
    const water = ([e, n]) => { let lo = 1e9, hi = -1e9; for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) if (x * x + y * y < 5) { const h = LEVELS.ground([e + x, n + y]); if (h != null) { lo = Math.min(lo, h); hi = Math.max(hi, h) } } return hi - lo < .011 && hi >= lo };
    return found.filter(f => near(f.at) && !water(f.at)).slice(0, 300).map(f => ({ at: f.at, tall: f.tall, spread: Math.max(2, Math.min(20, Math.round(2 * Math.sqrt(f.n * 4 / Math.PI) * 2) / 2)) }));
  }

  // Roof heights for a building, above the ground. low = trees close by may have been measured instead.
  function roof(b, list) {
    const [e0, n0, e1, n1] = box(b), hs = []; let ring = 0, tall = 0;
    for (let e = Math.floor(e0 / 2) * 2 - 3; e < e1 + 4; e += 2) for (let n = Math.floor(n0 / 2) * 2 - 3; n < n1 + 4; n += 2) {
      const p = [e, n], v = LEVELS.top(p); if (v == null) continue;
      if (inside(b, p)) { if (v > 1.5) hs.push(v) } else if (edge(b, p) > 1.5 && edge(b, p) < 5 && !list.some(c => inside(c, p) || edge(c, p) < 1.5)) { ring++; if (v > 3) tall++ }
    }
    if (hs.length < 3) return null; hs.sort((a, c) => a - c);
    return { ridge: hs[Math.floor(hs.length * .95)], eaves: hs[Math.floor(hs.length * .2)], low: ring > 0 && tall / ring > .25 };
  }

  // Joins short pieces into long lines
  function join(segs) {
    const key = p => Math.round(p[0] * 100) + ',' + Math.round(p[1] * 100), ends = new Map(), used = new Set(), out = [];
    segs.forEach((s, i) => s.forEach(p => { const k = key(p); ends.has(k) ? ends.get(k).push(i) : ends.set(k, [i]) }));
    const next = p => { const i = (ends.get(key(p)) || []).find(i => !used.has(i)); if (i == null) return null; used.add(i); const [a, b] = segs[i]; return key(a) === key(p) ? b : a };
    segs.forEach((s, i) => { if (used.has(i)) return; used.add(i); const l = [...s]; for (let p; p = next(l[l.length - 1]);) l.push(p); for (let p; p = next(l[0]);) l.unshift(p); out.push(l) });
    return out;
  }

  // OS data has road centre lines only, so the width is a guess from the kind of road
  const ROAD = { M: ['Motorway', 11], A: ['A road', 7.3], B: ['B road', 6], N: ['Other named road', 5.5], L: ['Lane or drive', 3.5] };
  const roadKind = name => (/(?:^|\()([MAB])\d/.exec(name) || [0, name ? 'N' : 'L'])[1];
  // Both edges of every road, with the parts that fall inside another road cut away so junctions stay open
  function roadEdges(roads, width) {
    const by = {}, all = [], bits = []; roads.forEach(r => { const w = width(roadKind(r.name)) / 2; (by[w] ||= []).push(...r.slice(1).map((p, i) => [r[i], p]).filter(s => hyp(...s) > .01)) });
    for (const w in by) by[w].forEach(s => all.push([...s, +w]));
    for (const k in by) join(by[k]).forEach(l => {
      const w = +k, dir = l.slice(1).map((p, i) => { const d = hyp(l[i], p); return [(p[0] - l[i][0]) / d, (p[1] - l[i][1]) / d] });
      for (const s of [w, -w]) dir.forEach((d, i) => {
        const at = (p, v) => [p[0] - v[1] * s, p[1] + v[0] * s]; bits.push([at(l[i], d), at(l[i + 1], d)]);
        const e = dir[i + 1]; if (!e) return; const turn = Math.atan2(d[0] * e[1] - d[1] * e[0], d[0] * e[0] + d[1] * e[1]); if (turn * s >= 0) return; // rounds the outside of a bend
        const n = Math.max(1, Math.ceil(Math.abs(turn) / .26)), q = Array.from({ length: n + 1 }, (_, j) => { const a = turn * j / n, c = Math.cos(a), z = Math.sin(a); return at(l[i + 1], [d[0] * c - d[1] * z, d[0] * z + d[1] * c]) });
        for (let j = 0; j < n; j++) bits.push([q[j], q[j + 1]]);
      });
    });
    const out = [], across = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y), t = ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l; return t < 0 || t > l ? 1e9 : Math.abs((p[0] - a[0]) * y - (p[1] - a[1]) * x) / l }; // roads stop square at their ends
    bits.forEach(([a, b]) => {
      const d = hyp(a, b), near = all.filter(([p, q, w]) => Math.min(p[0], q[0]) - w < Math.max(a[0], b[0]) && Math.max(p[0], q[0]) + w > Math.min(a[0], b[0]) && Math.min(p[1], q[1]) - w < Math.max(a[1], b[1]) && Math.max(p[1], q[1]) + w > Math.min(a[1], b[1]));
      const P = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], ok = t => near.every(([p, q, w]) => across(P(t), p, q) > w * .985 - .01), n = Math.max(1, Math.ceil(d / .5));
      let start = ok(0) ? 0 : null;
      for (let i = 1; i <= n; i++) {
        const now = ok(i / n); if (now === (start != null)) continue;
        let x = (i - 1) / n, y = i / n; for (let j = 0; j < 12; j++) { const m = (x + y) / 2; ok(m) === now ? y = m : x = m }
        if (now) start = y; else { out.push([P(start), P(x)]); start = null }
      }
      if (start != null) out.push([P(start), b]);
    });
    return join(out.filter(s => hyp(...s) > .02));
  }

  // Likely hard surfaces: flat, smooth, open ground close to a building. A lawn can look the same, so they're only ever suggestions.
  function hard(pts, list) {
    const [a, b, c, d] = box(pts), e0 = Math.floor(a) - 2, n0 = Math.floor(b) - 2, w = Math.ceil(c) + 2 - e0, h = Math.ceil(d) + 2 - n0, near = list.filter(x => x.some(p => p[0] > a - 20 && p[0] < c + 20 && p[1] > b - 20 && p[1] < d + 20));
    let m = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const p = [e0 + x + .5, n0 + y + .5]; if (!inside(pts, p) || near.some(q => inside(q, p)) || !near.some(q => edge(q, p) < 12) || (LEVELS.top(p) ?? 9) > .25) continue;
      const g = []; for (const j of [-1, 0, 1]) for (const i of [-1, 0, 1]) g.push(LEVELS.ground([p[0] + i, p[1] + j]) ?? 1e6);
      const av = g.reduce((s, v) => s + v) / 9, gx = (g[2] + g[5] + g[8] - g[0] - g[3] - g[6]) / 6, gy = (g[6] + g[7] + g[8] - g[0] - g[1] - g[2]) / 6;
      if (Math.hypot(gx, gy) < .14 && g.every((v, i) => Math.abs(v - av - gx * (i % 3 - 1) - gy * (Math.floor(i / 3) - 1)) < .06)) m[y * w + x] = 1;
    }
    const pass = all => { const o = new Uint8Array(w * h); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { let n = 0; for (const j of [-w, 0, w]) for (const i of [-1, 0, 1]) n += m[y * w + x + i + j]; o[y * w + x] = all ? n === 9 : n > 0 } m = o };
    pass(true); pass(false); // drops thin slivers
    const seen = new Uint8Array(w * h), out = [];
    for (let i = 0; i < m.length; i++) {
      if (!m[i] || seen[i]) continue; const todo = [i], own = new Set(todo); seen[i] = 1;
      while (todo.length) { const k = todo.pop(); for (const j of [k - 1, k + 1, k - w, k + w]) if (m[j] && !seen[j]) { seen[j] = 1; own.add(j); todo.push(j) } }
      if (own.size < 15) continue;
      const ring = join(LEVELS.contours([e0, n0], [e0 + w, n0 + h], ([e, n]) => own.has(Math.floor(n - n0) * w + Math.floor(e - e0)) ? 1 : 0, 0, Math.max(w, h), .5).by[1] || []).map(l => l.map(p => [p[0] + .5, p[1] + .5])).sort((x, y) => size(y) - size(x))[0];
      if (ring && size(ring) > 12 && size(ring) < own.size * 1.4) out.push(thin(ring));
    }
    return out.sort((x, y) => size(y) - size(x)).slice(0, 10);
  }
  const size = p => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + (a[0] - p[0][0]) * (b[1] - p[0][1]) - (b[0] - p[0][0]) * (a[1] - p[0][1]) }, 0)) / 2;
  // Fewer corners, within about half a metre of the same shape
  function thin(p) {
    const cut = l => { let k = 0, far = .6; for (let i = 1; i < l.length - 1; i++) { const d = toLine(l[i], l[0], l.at(-1)); if (d > far) { far = d; k = i } } return k ? [...cut(l.slice(0, k + 1)).slice(0, -1), ...cut(l.slice(k))] : [l[0], l.at(-1)] };
    const h = p.length >> 1, o = [...cut(p.slice(0, h + 1)).slice(0, -1), ...cut(p.slice(h))]; return hyp(o[0], o.at(-1)) < .05 ? o.slice(0, -1) : o;
  }

  // Trims a building or a piece of road to the edge of the sheet
  function trim(p, [a, b, c, d]) {
    [[0, a, 1], [0, c, -1], [1, b, 1], [1, d, -1]].forEach(([k, v, s]) => { const ok = q => (q[k] - v) * s >= 0; p = p.flatMap((q, i) => { const w = p[(i + p.length - 1) % p.length], t = (v - w[k]) / (q[k] - w[k]), x = [w[0] + (q[0] - w[0]) * t, w[1] + (q[1] - w[1]) * t]; return ok(q) ? ok(w) ? [q] : [x, q] : ok(w) ? [x] : [] }) });
    return p;
  }

  // o: pts (boundary), buffer, gap (contours), every (spot levels), check, zero (floor level or null), spots and lines from a drawing
  async function build(o) {
    const near = (p, more = 0) => inside(o.pts, p) || edge(o.pts, p) <= o.buffer + more, b = box(o.pts), B = [b[0] - o.buffer, b[1] - o.buffer, b[2] + o.buffer, b[3] + o.buffer];
    if (Math.max(B[2] - B[0], B[3] - B[1]) > 800) throw new Error('that boundary is over 800 m across, so draw a smaller one');
    const c = [(B[0] + B[2]) / 2, (B[1] + B[3]) / 2], reach = Math.max(B[2] - B[0], B[3] - B[1]), all = []; for (let e = B[0]; e <= B[2] + 400; e += 400) for (let n = B[1]; n <= B[3] + 400; n += 400) all.push([Math.min(e, B[2]), Math.min(n, B[3])]);
    if (!await LEVELS.load(all, 10)) throw new Error('the ground heights didn’t load, and they need signal the first time');
    const list = await LEVELS.buildings(c, reach), roads = await LEVELS.roads(c, reach), S = surface(o.spots, p => near(p, 25)), out = [], zero = o.zero == null ? 0 : o.zero - (o.local ? S.off : 0), h = Math.max(.35, o.every / 9);
    const put = (l, p, more) => out.push({ l, p, ...more }), say = (l, t, at, size = h) => out.push({ l, t, at, h: size });
    const seen = new Set(), sheet = [B[0] - 5, B[1] - 5, B[2] + 5, B[3] + 5], lines = (l, keep) => join(l.slice(1).map((p, i) => [l[i], p]).filter(keep).map(s => trim(s, sheet).filter((q, i, a) => a.findIndex(z => hyp(z, q) < .001) === i)).filter(s => s.length > 1));
    (o.lines || []).forEach(l => lines(l, s => near(s[0]) || near(s[1])).forEach(p => put('DRAWING', p)));
    const by15 = s => near([(s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2], 15), street = [];
    roads.forEach(r => { const k = r[0] + '|' + r.at(-1); if (seen.has(k)) return; seen.add(k); const x = box(r); if (x[0] < B[2] + 30 && x[2] > B[0] - 30 && x[1] < B[3] + 30 && x[3] > B[1] - 30) street.push(r); lines(r.slice(0), by15).forEach(l => { put('ROADS', l); if (r.name) say('ROADS', r.name, l[l.length >> 1]) }) });
    // pieces outside the sheet aren't needed
    const part = street.flatMap(r => r.slice(1).map((p, i) => Object.assign([r[i], p], { name: r.name }))).filter(s => { const x = box(s); return x[0] < B[2] + 30 && x[2] > B[0] - 30 && x[1] < B[3] + 30 && x[3] > B[1] - 30 });
    roadEdges(part, k => o.road ? o.road(k) : ROAD[k][1]).forEach(l => lines(l, by15).forEach(p => put('ROAD-EDGES', p)));
    const k = LEVELS.contours(B, [B[2], B[3]], S.z, zero, Math.max(B[2] - B[0], B[3] - B[1]), o.gap);
    const major = o.gap < 1 ? Math.round(1 / o.gap) : 5;
    for (const m in k.by) join(k.by[m].filter(s => near(s[0]))).forEach(l => { if (l.length < 4) return; put('CONTOURS', l, { w: !(m % major) }); if (!(m % major) && l.length > 12) say('CONTOURS', o.zero == null ? (m * o.gap).toFixed(2) : sign(m * o.gap), l[l.length >> 1]) });
    const spot = (p, v) => { put('SPOT-LEVELS', [[p[0] - .2, p[1]], [p[0] + .2, p[1]]]); put('SPOT-LEVELS', [[p[0], p[1] - .2], [p[0], p[1] + .2]]); say('SPOT-LEVELS', o.zero == null ? v.toFixed(2) : sign(v - zero), [p[0] + .25, p[1] + .15]) };
    const real = []; S.use.filter(s => near(s)).forEach(s => { if (real.every(r => hyp(r, s) > o.every * .6)) { real.push(s); spot(s, s[2] - S.off) } });
    for (let e = Math.ceil(B[0] / o.every) * o.every; e <= B[2]; e += o.every) for (let n = Math.ceil(B[1] / o.every) * o.every; n <= B[3]; n += o.every) { const p = [e, n], v = near(p) && !list.some(x => inside(x, p)) && real.every(r => hyp(r, p) > o.every * .6) ? S.z(p) : null; if (v != null) spot(p, v) }
    list.filter(x => x.some(p => near(p))).forEach(x => { const cut = trim(x, sheet); if (cut.length < 3) return; put('BUILDINGS', cut, { c: true, w: true }); const r = roof(x, list), m = box(cut); if (r) ['Ridge ' + r.ridge.toFixed(1), 'Eaves ' + r.eaves.toFixed(1), ...(r.low ? ['low confidence'] : [])].forEach((t, i) => say('BUILDINGS', t, [(m[0] + m[2]) / 2 - h * 2, (m[1] + m[3]) / 2 - i * h * 1.5])) });
    put('BOUNDARY', o.pts, { c: true, w: true });
    const check = S.use.filter(s => near(s) && Math.abs(s[4]) > o.check); check.forEach(s => { put('CHECK-LEVELS', circle(s, .9, 12), { c: true, w: true }); say('CHECK-LEVELS', 'LiDAR ' + sign(-s[4]), [s[0] + 1, s[1] - .5]) });
    return { shapes: out, box: B, trees: o.trees ? trees(list, near, B) : [], check: check.length, compared: S.use.filter(s => near(s)).length, off: S.off };
  }

  const wrap = (t, n) => t.split(' ').reduce((l, w) => { if ((l.at(-1) + ' ' + w).length > n) l.push(w); else l[l.length - 1] += (l.at(-1) ? ' ' : '') + w; return l }, ['']);
  const colour = (s, l) => s.colour || LAYERS[l][0];
  // The label every sheet carries, under the drawing
  function notes(d, lines) {
    const [a, b, c, e] = d.box, w = c - a, h = w / 60, l = lines.flatMap(t => wrap(t, 100)), y = b - 6, end = y - h * (2 + l.length * 1.6), m = 6;
    return [{ l: 'NOTES', p: [[a - m, end], [c + m, end], [c + m, e + m], [a - m, e + m]], c: true }, ...l.map((t, i) => ({ l: 'NOTES', t, at: [a, y - h * (2 + i * 1.6)], h }))];
  }

  // Site Pack's own drawing format. The edges must match what dwgview.js works out from the DXF, or positions shift on other devices.
  function toVec(shapes) {
    const pts = shapes.flatMap(s => s.p || []), b = [1e9, 1e9, -1e9, -1e9]; pts.forEach(([e, n]) => { b[0] = Math.min(b[0], e); b[1] = Math.min(b[1], n); b[2] = Math.max(b[2], e); b[3] = Math.max(b[3], n) });
    const pad = (b[2] - b[0]) * .04, padY = (b[3] - b[1]) * .04, minX = b[0] - pad, maxY = b[3] + padY, X = p => [p[0] - minX, maxY - p[1]], layers = {}, G = {}, texts = [], verts = [];
    shapes.forEach(s => {
      const c = colour(s, s.l); (layers[s.l] ||= { name: s.l, on: true, color: LAYERS[s.l][0], count: 0 }).count++;
      if (s.t) { const [x, y] = X(s.at); texts.push({ x, y, h: s.h, r: 0, t: s.t, layer: s.l, color: c, attach: 7 }); return }
      const q = (s.c ? [...s.p, s.p[0]] : s.p).map(X); (G[s.l + c] ||= { layer: s.l, color: c, lines: [] }).lines.push(Float32Array.from(q.flat()));
      if (!/CONTOURS|TREES|SPOT/.test(s.l)) verts.push(...q.flat());
    });
    return { format: 'sitepack-vector-1', w: b[2] - b[0] + 2 * pad, h: b[3] - b[1] + 2 * padY, minX, maxY, unitM: 1, insunits: 6, layers, groups: Object.values(G), texts, points: [], verts: Float32Array.from(verts) };
  }

  // AutoCAD R12 DXF at true grid coordinates
  function toDXF(shapes) {
    const o = [], g = (c, v) => o.push(c, typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : String(v).replace(/−/g, '-').replace(/©/g, '(c)').replace(/[^\x20-\x7e]/g, '')), names = [...new Set([...Object.keys(LAYERS).filter(k => !/DRAWING|CHECK/.test(k)), ...shapes.map(s => s.l)])];
    g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$ACADVER'); g(1, 'AC1009'); g(0, 'ENDSEC'); g(0, 'SECTION'); g(2, 'TABLES');
    g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 1); g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, 0); g(0, 'ENDTAB');
    g(0, 'TABLE'); g(2, 'LAYER'); g(70, names.length); names.forEach(n => { g(0, 'LAYER'); g(2, n); g(70, 0); g(62, LAYERS[n][1]); g(6, 'CONTINUOUS') }); g(0, 'ENDTAB'); g(0, 'ENDSEC'); g(0, 'SECTION'); g(2, 'ENTITIES');
    shapes.forEach(s => {
      if (s.t) { g(0, 'TEXT'); g(8, s.l); g(10, s.at[0]); g(20, s.at[1]); g(30, 0); g(40, s.h); g(1, s.t); return }
      g(0, 'POLYLINE'); g(8, s.l); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, s.c ? 1 : 0); s.p.forEach(p => { g(0, 'VERTEX'); g(8, s.l); g(10, p[0]); g(20, p[1]); g(30, 0) }); g(0, 'SEQEND'); g(8, s.l);
    });
    g(0, 'ENDSEC'); g(0, 'EOF'); return o.join('\r\n') + '\r\n';
  }

  // Makes a box as big as the sheet it will be printed on, at the same scale
  function page(B) {
    const mm = 72 / 25.4, w = 1190.55 - 232 - 84, h = 841.89 - 56, S = [100, 200, 250, 500, 750, 1000, 1250, 2500, 5000].find(s => (B[2] - B[0]) * 1000 / s * mm <= w && (B[3] - B[1]) * 1000 / s * mm <= h); if (!S) return B;
    const k = S / 1000 / mm * .4999, x = (B[0] + B[2]) / 2, y = (B[1] + B[3]) / 2; return [x - w * k, y - h * k, x + w * k, y + h * k];
  }

  // A3 landscape PDF to a standard scale, with the title block down the right
  async function toPDF(shapes, B, title) {
    const W = 1190.55, H = 841.89, M = 28, side = 232, mm = 72 / 25.4, w = W - side - M * 3, h = H - M * 2, S = [100, 200, 250, 500, 750, 1000, 1250, 2500, 5000].find(s => (B[2] - B[0]) * 1000 / s * mm <= w && (B[3] - B[1]) * 1000 / s * mm <= h) || 10000, k = 1000 / S * mm;
    const ox = M + (w - (B[2] - B[0]) * k) / 2 - B[0] * k, oy = M + (h - (B[3] - B[1]) * k) / 2 - B[1] * k, X = p => [p[0] * k + ox, p[1] * k + oy], f = v => v.toFixed(2), o = [];
    const rgb = c => [1, 3, 5].map(i => (parseInt(c.slice(i, i + 2), 16) / 255).toFixed(2)).join(' '), win = { '–': '\x96', '’': '\x92', '−': '-', '‘': '\x91' };
    const text = (t, x, y, size, bold, c = '#1b1b1b') => o.push(`BT /F${bold ? 2 : 1} ${f(size)} Tf ${rgb(c)} rg ${f(x)} ${f(y)} Td (${[...String(t)].map(a => win[a] || (a.charCodeAt(0) < 256 ? a : '?')).join('').replace(/[\\()]/g, '\\$&')}) Tj ET`);
    const line = (p, c, width, closed) => o.push(`${rgb(c)} RG ${width} w ` + p.map((q, i) => `${f(q[0])} ${f(q[1])} ${i ? 'l' : 'm'}`).join(' ') + (closed ? ' s' : ' S'));
    o.push('q', `${M} ${M} ${f(w)} ${f(h)} re W n`, '1 j 1 J');
    Object.keys(LAYERS).forEach(l => shapes.filter(s => s.l === l && l !== 'NOTES').forEach(s => { const c = colour(s, l); if (s.t) { const [x, y] = X(s.at); text(s.t, x, y, Math.max(3.6, Math.min(7, s.h * k)), false, c) } else line(s.p.map(X), c, l === 'BOUNDARY' ? 1.4 : s.w ? .8 : .35, s.c) }));
    o.push('Q'); const rect = (x, y, a, b) => line([[x, y], [x + a, y], [x + a, y + b], [x, y + b]], '#1b1b1b', .8, true); rect(M, M, w, h); const L = W - side - M; rect(L, M, side, h);
    let y = H - M - 26; const para = (t, size, bold, gap = 1.35) => wrap(t, Math.floor((side - 20) / size / .5)).forEach(s => { text(s, L + 10, y, size, bold); y -= size * gap });
    para(title.name, 15, true); para(title.kind || 'Indicative topographical survey', 10, true); y -= 4; title.lines.forEach(t => para(t, 9)); para(`Scale 1:${S} at A3`, 9, true); para(new Date().toLocaleDateString('en-GB'), 9); y -= 12;
    // north arrow and scale bar
    line([[L + 30, y - 46], [L + 30, y]], '#1b1b1b', 1.2); line([[L + 23, y - 14], [L + 30, y], [L + 37, y - 14]], '#1b1b1b', 1.2); text('N', L + 25, y + 4, 12, true); text('Grid north', L + 12, y - 58, 7);
    const step = [1, 2, 5, 10, 20, 50, 100, 200].find(s => s * k * 2 > 60) || 500; [0, 1].forEach(i => { const x = L + 64 + i * step * k; line([[x, y - 30], [x + step * k, y - 30], [x + step * k, y - 24], [x, y - 24]], '#1b1b1b', .8, true); if (!i) o.push(`0.1 0.1 0.1 rg ${f(x)} ${f(y - 30)} ${f(step * k)} 6 re f`) }); [0, 1, 2].forEach(i => text(i * step + (i === 2 ? ' m' : ''), L + 62 + i * step * k, y - 41, 7)); y -= 84;
    text('Legend', L + 10, y, 10, true); y -= 16; Object.entries(LAYERS).forEach(([l, v]) => { if (!v[2] || !shapes.some(s => s.l === l)) return; line([[L + 10, y + 3], [L + 34, y + 3]], v[0], l === 'BOUNDARY' || l === 'BUILDINGS' ? 1.6 : .9); text(v[2], L + 42, y, 8.5); y -= 14 });
    if (title.note == null) { text('Roof heights are above the ground beside them.', L + 10, y, 7); y -= 22; para('Datum', 10, true); para(title.datum, 8) } y -= 8; para(title.note ?? NOTE, 8, true); y -= 6; para(title.credit ?? CREDIT, 7.5); if (title.extra) { y -= 6; para(title.extra, 8, true) }
    return pdf([o.join('\n')], W, H);
  }

  // Puts finished pages into a PDF file
  async function pdf(pages, W, H) {
    const bytes = s => Uint8Array.from(s, c => c.charCodeAt(0) & 255), parts = [], at = []; let len = 0;
    const add = b => { b = typeof b === 'string' ? bytes(b) : b; parts.push(b); len += b.length }, obj = (...b) => { at.push(len); add(`${at.length} 0 obj\n`); b.forEach(add); add('\nendobj\n') };
    const font = n => `<< /Type /Font /Subtype /Type1 /BaseFont /${n} /Encoding /WinAnsiEncoding >>`;
    add('%PDF-1.4\n'); obj('<< /Type /Catalog /Pages 2 0 R >>'); obj(`<< /Type /Pages /Kids [${pages.map((p, i) => 5 + i * 2 + ' 0 R').join(' ')}] /Count ${pages.length} >>`); obj(font('Helvetica')); obj(font('Helvetica-Bold'));
    for (const [i, p] of pages.entries()) {
      obj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${6 + i * 2} 0 R /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> >>`);
      const body = new Uint8Array(await new Response(new Blob([bytes(p)]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
      obj(`<< /Length ${body.length} /Filter /FlateDecode >>\nstream\n`, body, '\nendstream');
    }
    const x = len, n = at.length + 1;
    add(`xref\n0 ${n}\n0000000000 65535 f \n${at.map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  // An issued quote as an A4 PDF
  async function quotePDF(d, date, stages) {
    const W = 595.28, H = 841.89, M = 48, R = W - M, pages = []; let o, y;
    const gbp = n => '£' + (+n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), win = { '–': '\x96', '’': '\x92', '‘': '\x91', '−': '-', '“': '\x93', '”': '\x94' };
    const wide = (t, s) => [...t].reduce((a, c) => a + (/[ .,:;'|il]/.test(c) ? .278 : /[A-Z]/.test(c) ? .69 : .556), 0) * s;
    const page = () => { o = []; pages.push(o); y = H - M }, room = h => { if (y - h < M) page() };
    const put = (t, x, s, bold) => o.push(`BT /F${bold ? 2 : 1} ${s} Tf 0.1 0.1 0.1 rg ${x.toFixed(2)} ${y.toFixed(2)} Td (${[...String(t)].map(a => win[a] || (a.charCodeAt(0) < 256 ? a : '?')).join('').replace(/[\\()]/g, '\\$&')}) Tj ET`);
    const para = (t, s, bold, w = R - M) => wrap(String(t), Math.floor(w / s / .5)).forEach(l => { room(s * 1.35); put(l, M, s, bold); y -= s * 1.35 }), right = (t, s, bold, x = R) => put(t, x - wide(t, s), s, bold);
    page(); para(d.final ? 'Final quote' : 'Quote', 22, true); y -= 4; [d.name, d.client, date].filter(Boolean).forEach(t => para(t, 11)); y -= 12;
    stages.forEach((name, n) => {
      const l = d.lines.filter(x => x.stage === n); if (!l.length) return; room(60); para(name, 12, true); o.push(`0.18 0.37 0.24 RG 0.8 w ${M} ${(y + 8).toFixed(2)} m ${R} ${(y + 8).toFixed(2)} l S`); y -= 6;
      l.forEach(x => { room(44); right(gbp(x.shown), 10, true); right(`${x.qty} ${x.unit}${x.rate == null ? '' : ' @ ' + gbp(x.rate)}`, 8.5, false, R - 75); para(x.name, 10, true, 235); if (x.spec) para(x.spec, 8, false, 330); y -= 7 }); y -= 6;
    });
    if (d.lines.length || !d.maint) { room(70); if (d.vat) { right('Total ex VAT ' + gbp(d.subtotal), 10); y -= 14; right('VAT ' + gbp(d.vat), 10); y -= 14 } y -= 6; right(`Total ${gbp(d.total)}${d.includesVat ? ' including VAT' : ''}`, 15, true); y -= 26 }
    if (d.maint) {
      const m = d.maint, col = [R - 150, R - 75, R]; room(110); para('Maintenance', 12, true); y += 12 * 1.35; ['A visit', 'A month', 'A year'].forEach((t, i) => right(t, 8.5, true, col[i])); y -= 12 * 1.35; o.push(`0.18 0.37 0.24 RG 0.8 w ${M} ${(y + 8).toFixed(2)} m ${R} ${(y + 8).toFixed(2)} l S`); y -= 6;
      m.lines.forEach(x => { room(44); [x.shown, x.month, x.year].forEach((v, i) => right(gbp(v), 10, true, col[i])); para(x.name, 10, true, 280); para(`${x.qty} ${x.unit}. ${x.spec}`, 8, false, 280); y -= 7 });
      room(50); y -= 6; right(`${gbp(m.month)} a month${m.tax}`, 15, true); y -= 16; right(`${gbp(m.year)} a year${m.tax}`, 10); y -= 24;
    }
    if (d.levels) para(d.levels, 10, true); para(d.footer || '', 9);
    return pdf(pages.map(p => p.join('\n')), W, H);
  }
  return { ROAD, hard, size, build, toVec, toDXF, toPDF, page, quotePDF, notes, circle, NOTE, CREDIT };
})();
