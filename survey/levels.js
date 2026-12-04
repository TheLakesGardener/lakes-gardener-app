// Approximate ground levels for the survey, from Environment Agency LiDAR. Kept on the phone so they work without signal.
// Positions are national grid metres [e, n]. LEVELS.load(points) fetches the heights around some points, then ground() and above() read them.
window.LEVELS = (() => {
  const squares = new Map(), busy = new Map(); // "e_n" of each 500 m square

  // ---------- latitude/longitude to the national grid, with a correction that brings it within about half a metre in England
  const CE = [.018, -.538, .117, .137, .551, .029, -.012, -.018, .09, -.02], CN = [-1.603, -.107, -.213, -.263, -.097, .364, .038, -.03, 0, .007];
  function grid([lat, lng]) {
    const r = Math.PI / 180, { sin, cos, tan, sqrt, atan2 } = Math, f1 = lat * r, l1 = lng * r;
    let a = 6378137, b = 6356752.3142, e2 = 1 - b * b / (a * a), nu = a / sqrt(1 - e2 * sin(f1) ** 2);
    const x = nu * cos(f1) * cos(l1), y = nu * cos(f1) * sin(l1), z = nu * (1 - e2) * sin(f1), s = 1 + 20.4894e-6, k = r / 3600, rx = -.1502 * k, ry = -.247 * k, rz = -.8421 * k;
    const X = -446.448 + s * x - rz * y + ry * z, Y = 125.157 + rz * x + s * y - rx * z, Z = -542.06 - ry * x + rx * y + s * z, p = sqrt(X * X + Y * Y);
    a = 6377563.396; b = 6356256.909; e2 = 1 - b * b / (a * a);
    let f = atan2(Z, p * (1 - e2)); for (let i = 0; i < 8; i++) { nu = a / sqrt(1 - e2 * sin(f) ** 2); f = atan2(Z + e2 * nu * sin(f), p) }
    const F = .9996012717, f0 = 49 * r, n = (a - b) / (a + b), d = f - f0, u = f + f0, D = atan2(Y, X) + 2 * r; nu = a * F / sqrt(1 - e2 * sin(f) ** 2);
    const rho = a * F * (1 - e2) / (1 - e2 * sin(f) ** 2) ** 1.5, h = nu / rho - 1, c = cos(f), S = sin(f), t = tan(f) ** 2;
    const M = b * F * ((1 + n + 1.25 * n ** 2 + 1.25 * n ** 3) * d - (3 * n + 3 * n ** 2 + 2.625 * n ** 3) * sin(d) * cos(u) + (1.875 * n ** 2 + 1.875 * n ** 3) * sin(2 * d) * cos(2 * u) - 35 / 24 * n ** 3 * sin(3 * d) * cos(3 * u));
    const N = M - 1e5 + nu / 2 * S * c * D ** 2 + nu / 24 * S * c ** 3 * (5 - t + 9 * h) * D ** 4 + nu / 720 * S * c ** 5 * (61 - 58 * t + t * t) * D ** 6;
    const E = 4e5 + nu * c * D + nu / 6 * c ** 3 * (nu / rho - t) * D ** 3 + nu / 120 * c ** 5 * (5 - 18 * t + t * t + 14 * h - 58 * t * h) * D ** 5;
    const i = E / 1e5 - 3.5, j = N / 1e5 - 3.5, q = [1, i, j, i * i, i * j, j * j, i ** 3, i * i * j, i * j * j, j ** 3], fix = C => q.reduce((v, m, w) => v + m * C[w], 0);
    return [E + fix(CE), N + fix(CN)];
  }
  // Grid to latitude/longitude, from anywhere in England
  const ungrid = q => { let p = [54.5, -3]; for (let i = 0; i < 8; i++) p = backFrom(p)(q); return p };
  // Grid back to latitude/longitude, close to a known latitude and longitude (accurate over a few hundred metres)
  function backFrom(at) {
    const [e, n] = grid(at), d = 1e-4, [e1, n1] = grid([at[0] + d, at[1]]), [e2, n2] = grid([at[0], at[1] + d]);
    const a = (e1 - e) / d, b = (e2 - e) / d, c = (n1 - n) / d, g = (n2 - n) / d, k = a * g - b * c;
    return ([E, N]) => [at[0] + (g * (E - e) - b * (N - n)) / k, at[1] + (a * (N - n) - c * (E - e)) / k];
  }

  // ---------- storage on the phone
  const db = () => new Promise((ok, no) => { const r = indexedDB.open('lidar', 1); r.onupgradeneeded = () => r.result.createObjectStore('sq'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) });
  const keep = async (mode, fn) => { const d = await db(); try { return await new Promise((ok, no) => { const r = fn(d.transaction('sq', mode).objectStore('sq')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) }) } finally { d.close() } };

  async function unpack(bytes) {
    const raw = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    const g = new Int16Array(250000), top = new Uint8Array(62500);
    for (let y = 0, i = 0; y < 500; y++) for (let x = 0; x < 500; x++, i++) {
      const z = raw[i] | raw[250000 + i] << 8, d = z >> 1 ^ -(z & 1);
      g[i] = d + (x && y ? g[i - 1] + g[i - 500] - g[i - 501] : x ? g[i - 1] : y ? g[i - 500] : 0);
    }
    for (let y = 0, i = 0; y < 250; y++) for (let x = 0, v = 0; x < 250; x++, i++) top[i] = v = v + raw[500000 + i] & 255;
    return { g, top };
  }
  let sb = null;
  async function fetchSquare(e, n) {
    if (sb) { const r = await sb.functions.invoke('lidar', { body: { e, n } }).catch(() => ({})); if (r.data instanceof Blob) return new Uint8Array(await r.data.arrayBuffer()) }
    return (await import('../supabase/functions/lidar/core.js')).square(e, n); // straight from the Environment Agency
  }
  function square(e, n) {
    const k = e + '_' + n;
    if (squares.has(k)) return true;
    if (!busy.has(k)) busy.set(k, (async () => {
      let b = await keep('readonly', s => s.get(k)).catch(() => null);
      if (!b) { if (!navigator.onLine) throw new Error('offline'); b = await fetchSquare(e, n); await keep('readwrite', s => s.put(b, k)).catch(() => {}) }
      squares.set(k, await unpack(b));
    })().finally(() => busy.delete(k)));
    return busy.get(k);
  }
  // Saves the rest of each 5 km tile to our own storage, 1 km at a time, while the survey is open
  const filling = new Set();
  async function fill(tile) {
    const k = 'sv_tile_' + tile.join('_');
    if (!sb || filling.has(k) || localStorage.getItem(k)) return; filling.add(k);
    try { for (let i = 0; i < 40 && navigator.onLine; i++) { const { data } = await sb.functions.invoke('lidar', { body: { tile } }); if (!data || data.full) break; if (data.done >= data.total) { localStorage.setItem(k, 1); break } await new Promise(ok => setTimeout(ok, 4000)) } } catch (x) {} finally { filling.delete(k) }
  }
  // True once every square within `margin` metres of the points is ready
  async function load(points, margin = 150) {
    const want = new Set(), tiles = new Set();
    for (const [e, n] of points) { for (const i of [-margin, margin]) for (const j of [-margin, margin]) want.add([Math.floor((e + i) / 500) * 500, Math.floor((n + j) / 500) * 500].join()); tiles.add([e, n].map(v => Math.floor(v / 5000) * 5000).join()) }
    const done = await Promise.allSettled([...want].map(w => square(...w.split(',').map(Number))));
    const ok = done.every(d => d.status === 'fulfilled');
    const now = new Set([...want].map(w => w.replace(',', '_'))); for (const k of squares.keys()) { if (squares.size <= 40) break; if (!now.has(k)) squares.delete(k) } // the rest stay saved on the device
    if (ok) tiles.forEach(t => fill(t.split(',').map(Number)));
    return ok;
  }

  // ---------- a whole area kept on the phone for working without signal: heights, buildings and roads
  const within = ([e, n], r) => { const o = []; for (let E = Math.floor((e - r) / 500) * 500; E < e + r; E += 500) for (let N = Math.floor((n - r) / 500) * 500; N < n + r; N += 500) if (Math.hypot(Math.max(E - e, 0, e - E - 500), Math.max(N - n, 0, n - N - 500)) < r) o.push([E, N]); return o };
  async function left(p, r) { const have = new Set(await keep('readonly', s => s.getAllKeys())); return within(p, r).filter(q => !have.has(q.join('_'))) }
  const missing = async (p, r) => (await left(p, r)).length;
  async function saveArea(p, r, tell) {
    const c = await caches.open('survey-data'), dirs = new Set(within(p, r + 500).map(q => q.map(v => Math.floor(v / 5000) * 5000).join('_')));
    for (const k of dirs) for (const d of ['buildings', 'roads']) { const u = `${d}/${k}.json`, f = await fetch(u); if (f.ok) await c.put(u, f); else if (f.status !== 404) throw new Error('the building outlines didn’t load') }
    const todo = await left(p, r), all = todo.length; let n = 0, bad = 0;
    const one = async () => { while (todo.length) { const [e, m] = todo.shift(); try { const b = await fetchSquare(e, m); await keep('readwrite', s => s.put(b, e + '_' + m)) } catch (x) { bad++ } tell(++n, all) } };
    await Promise.all([1, 2, 3, 4, 5].map(one)); return bad;
  }

  // ---------- reading heights
  const cell = (e, n) => { const E = Math.floor(e / 500) * 500, N = Math.floor(n / 500) * 500, s = squares.get(E + '_' + N); return s && [s, Math.floor(e - E), 499 - Math.floor(n - N)] };
  const metre = (e, n) => { const c = cell(e, n), v = c ? c[0].g[c[2] * 500 + c[1]] : -32768; return v === -32768 ? NaN : v * .05 };
  function at(e, n) { // smoothed between the four nearest readings
    const x = e - .5, y = n - .5, i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
    return (metre(i, j) * (1 - u) + metre(i + 1, j) * u) * (1 - v) + (metre(i, j + 1) * (1 - u) + metre(i + 1, j + 1) * u) * v;
  }
  const real = v => Number.isFinite(v) ? v : null;
  const ground = ([e, n]) => real(at(e, n));
  // Tallest thing in the 2 m square at a point, above the ground
  const top = ([e, n]) => { const c = cell(e, n); return c ? c[0].top[(c[2] >> 1) * 250 + (c[1] >> 1)] * .2 : null };
  // Tallest thing within r metres, above the ground
  function above([e, n], r) {
    let top = null;
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (i * i + j * j <= r * r) { const c = cell(e + i, n + j); if (c) top = Math.max(top ?? 0, c[0].top[(c[2] >> 1) * 250 + (c[1] >> 1)] * .2) }
    return top;
  }
  // Contour lines for an area, counted from `zero`. z([e, n]) gives the height. { every, lines: [[[e, n], [e, n]], …], bold: […] }
  function contours([e0, n0], [e1, n1], z, zero = 0, cells = 140, gap = 0) {
    const step = Math.max(.5, Math.max(e1 - e0, n1 - n0) / cells), w = Math.ceil((e1 - e0) / step) + 1, h = Math.ceil((n1 - n0) / step) + 1, W = w + 2;
    const raw = new Float64Array(W * (h + 2)), v = new Float64Array(w * h); let lo = 1e9, hi = -1e9;
    for (let j = 0, i = 0; j < h + 2; j++) for (let k = 0; k < W; k++, i++) raw[i] = (z([e0 + (k - 1) * step, n0 + (j - 1) * step]) ?? NaN) - zero;
    for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i++) { // smoothed a little
      let t = 0; for (const a of [0, 1, 2]) for (const b of [0, 1, 2]) t += raw[(j + a) * W + k + b];
      v[i] = t / 9; if (v[i] < lo) lo = v[i]; if (v[i] > hi) hi = v[i];
    }
    const every = gap || [.1, .25, .5, 1, 2, 5, 10, 25, 50].find(s => (hi - lo) / s <= 14) || 100, by = {};
    for (let j = 0; j < h - 1; j++) for (let k = 0; k < w - 1; k++) {
      const q = [[k, j], [k + 1, j], [k + 1, j + 1], [k, j + 1]], c4 = q.map(([a, b]) => v[b * w + a]);
      if (c4.some(Number.isNaN)) continue;
      for (let m = Math.ceil(Math.min(...c4) / every); m * every <= Math.max(...c4); m++) {
        const c = m * every, cut = [];
        for (let i = 0; i < 4; i++) { const a = c4[i], b = c4[(i + 1) % 4]; if (a < c === b < c) continue; const t = (c - a) / (b - a), A = q[i], B = q[(i + 1) % 4]; cut.push([e0 + (A[0] + (B[0] - A[0]) * t) * step, n0 + (A[1] + (B[1] - A[1]) * t) * step]) }
        for (let i = 0; i + 1 < cut.length; i += 2) (by[m] ||= []).push([cut[i], cut[i + 1]]);
      }
    }
    const some = fn => Object.keys(by).filter(fn).flatMap(m => by[m]);
    return { every, by, lines: some(m => m % 5), bold: some(m => !(m % 5)) };
  }

  // ---------- spot levels from a topographic survey: [[e, n, height], …]
  // A sloping plane fitted to the nearest levels. Nothing more than 25 m from a level.
  function topo(spots, [e, n]) {
    let s = 0, sx = 0, sy = 0, xx = 0, xy = 0, yy = 0, sz = 0, xz = 0, yz = 0, near = 1e9;
    for (const [a, b, z] of spots) { const x = a - e, y = b - n, d = x * x + y * y, w = 1 / (d + .3) ** 2; if (d < near) near = d; s += w; sx += w * x; sy += w * y; xx += w * x * x; xy += w * x * y; yy += w * y * y; sz += w * z; xz += w * x * z; yz += w * y * z }
    if (near > 625) return null;
    xx += s * .01; yy += s * .01;
    const D = s * (xx * yy - xy * xy) - sx * (sx * yy - xy * sy) + sy * (sx * xy - xx * sy);
    return (sz * (xx * yy - xy * xy) - sx * (xz * yy - xy * yz) + sy * (xz * xy - xx * yz)) / D;
  }
  // Finds the spot levels written on a DWG/DXF drawing. floor = the floor level, if the drawing states one.
  function readTopo(vec) {
    const by = {}, floor = [];
    for (const t of vec.texts || []) {
      const s = String(t.t).trim(), p = [(t.x + vec.minX) * vec.unitM, (vec.maxY - t.y) * vec.unitM], f = /\b(?:FFL|FFL?\.?|THL?|threshold|floor level)\b\D{0,6}(\d{1,4}\.\d{1,3})/i.exec(s);
      if (f) floor.push(+f[1]); else if (/^\+?\d{1,4}\.\d{1,3}\s*m?$/.test(s)) (by[t.layer] ||= []).push([...p, parseFloat(s)]);
    }
    const names = Object.keys(by), named = names.filter(k => /lev|spot|elev|height|topo/i.test(k) && !/eave|ridge|roof|wall|cover|manhole|floor|contour|invert/i.test(k) && by[k].length > 4), most = names.sort((a, b) => by[b].length - by[a].length)[0];
    let spots = (named.length ? named : most ? [most] : []).flatMap(k => by[k]);
    const mid = spots.map(s => s[2]).sort((a, b) => a - b)[spots.length >> 1]; spots = spots.filter(s => Math.abs(s[2] - mid) < 40);
    return { spots: spots.length > 4 ? spots : [], floor: floor[0] ?? null };
  }
  const isGrid = p => !!p && p[0] > 80000 && p[0] < 656000 && p[1] > 4000 && p[1] < 665000;

  // ---------- buildings and roads (OS OpenMap Local), kept in small files for the Lakes
  const files = new Map();
  async function os(dir, [e, n], r) {
    const all = new Set(), start = dir === 'roads' ? 1 : 0; // roads start with their name
    for (const i of [-r, r]) for (const j of [-r, r]) {
      const E = Math.floor((e + i) / 5000) * 5000, N = Math.floor((n + j) / 5000) * 5000, k = dir + '/' + E + '_' + N;
      if (!files.has(k)) { const f = await fetch(k + '.json').catch(() => null); if (!f) continue; files.set(k, f.ok ? (await f.json()).map(d => { let x = E * 10, y = N * 10; const o = []; for (let q = start; q < d.length; q += 2) o.push([(x += d[q]) / 10, (y += d[q + 1]) / 10]); o.name = start ? d[0] : ''; return o }) : []) }
      all.add(files.get(k));
    }
    return [...all].flat();
  }
  const buildings = async (p, r = 100) => (await os('buildings', p, r)).filter(b => b.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < r));
  const roads = (p, r) => os('roads', p, r);
  const inside = (b, [x, y]) => b.reduce((v, p, i) => { const q = b[(i + 1) % b.length]; return p[1] > y !== q[1] > y && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0] ? !v : v }, false);
  // The ground 1.5 m out from the nearest wall to a tapped door (or the tapped point, if there's no wall within 8 m)
  function outside(list, p) {
    let best = 8, at = p;
    for (const b of list) b.forEach((A, i) => {
      const B = b[(i + 1) % b.length], x = B[0] - A[0], y = B[1] - A[1], l = Math.hypot(x, y); if (!l) return;
      const t = Math.max(0, Math.min(1, ((p[0] - A[0]) * x + (p[1] - A[1]) * y) / l / l)), q = [A[0] + x * t, A[1] + y * t], d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (d >= best) return;
      const out = [1.5, -1.5].map(m => [q[0] - y / l * m, q[1] + x / l * m]).find(o => !list.some(c => inside(c, o)));
      if (out) { best = d; at = out }
    });
    return at;
  }
  return { missing, saveArea, grid, backFrom, load, ground, above, contours, topo, readTopo, isGrid, buildings, roads, inside, top, ungrid, outside, start: client => { sb = client } };
})();
