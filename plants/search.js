// UK plant library search: PLANTS.load(supabase client), PLANTS.search('rhodo pon'), PLANTS.find('Rhododendron ponticum').
// The library is in the private table plant_library, for signed-in owners and their teams only. A copy is kept on the device for offline use.
// Its rows are [botanical name, common names, spread in metres (0 = not known), 1 if a tree + 2 if sold by UK nurseries].
window.PLANTS = (() => {
  let rows = [], loading = null;
  const size = {}; // how many plants each genus has: the bigger, the more likely it's the one wanted
  const words = s => s.normalize('NFD').replace(/[̀-ͯ'’.]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w && w !== 'x');
  const KEY = 'plant-library', MONTH = 30 * 864e5;
  async function get(sb) {
    const box = await caches.open(KEY).catch(() => null), old = box && await box.match(KEY), saved = old && await old.json();
    if (saved && Date.now() - saved.at < MONTH) return saved.rows;
    const { data } = await sb.from('plant_library').select('rows').maybeSingle().then(r => r, () => ({}));
    if (data && data.rows) { if (box) await box.put(KEY, new Response(JSON.stringify({ at: Date.now(), rows: data.rows }))).catch(() => {}); return data.rows }
    if (saved) return saved.rows;
    throw new Error('no library yet');
  }
  const forget = () => { rows = []; loading = null; return caches.delete(KEY).catch(() => {}) }; // signed out
  const load = sb => loading = loading || get(sb)
    .then(l => { rows = l.map(([name, common, spread, flags]) => ({ name, common, spread, tree: !!(flags & 1), rank: (flags & 2 ? 0 : .06) + (name.includes("'") ? .05 : 0), latin: words(name), other: words(common), names: common.split(', ').map(words) }));
      rows.forEach(r => size[r.latin[0]] = (size[r.latin[0]] || 0) + 1) })
    .catch(() => { loading = null }); // no signal yet: names can still be typed, and it tries again next time

  // Fewest typing slips between q and the start of w
  function slips(q, w) {
    let row = [...Array(w.length + 1).keys()];
    for (let i = 1; i <= q.length; i++) {
      const next = [i];
      for (let j = 1; j <= w.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (q[i - 1] === w[j - 1] ? 0 : 1));
      row = next;
    }
    return Math.min(...row);
  }
  function search(text, max = 20) {
    const q = words(text);
    if (q.join('').length < 2) return [];
    const run = typos => {
      const seen = q.map(() => new Map()), out = [];
      const cost = (k, w) => {
        if (!seen[k].has(w)) {
          const t = q[k], allow = !typos || t[0] !== w[0] ? 0 : t.length > 7 ? 2 : t.length > 3 ? 1 : 0;
          let c = w === t ? 0 : w.startsWith(t) ? .1 : 99;
          if (c === 99 && allow) { const s = slips(t, w); if (s <= allow) c = s }
          seen[k].set(w, c);
        }
        return seen[k].get(w);
      };
      for (const r of rows) {
        let total = 0;
        for (let k = 0; k < q.length && total < 99; k++) {
          let best = 99;
          for (const w of r.latin) best = Math.min(best, cost(k, w));
          for (const w of r.other) best = Math.min(best, cost(k, w));
          total += best;
        }
        if (total >= 99) continue;
        // botanical name starts with it, or it's the whole common name; then "English lavender" before "lavender trumpet vine"; then the plainest name
        const end = q.length - 1, hit = (k, w) => !!w && cost(k, w) < 99;
        const first = hit(0, r.latin[0]) || r.names.some(n => n.length === q.length && q.every((t, k) => hit(k, n[k]))) ? 0 : r.names.some(n => hit(end, n[n.length - 1])) ? .2 : .6;
        out.push([total + first + r.latin.length * .01 + r.rank * (r.latin.length > 1) - Math.min(size[r.latin[0]], 100) / 500, r]);
      }
      return out.sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name)).slice(0, max).map(x => x[1]);
    };
    const exact = run(false);
    return exact.length ? exact : run(true);
  }
  // Library entry for a botanical name from plant ID
  const find = name => { const k = words(name).join(' '); return rows.find(r => r.latin.join(' ') === k) };
  return { load, forget, search, find };
})();
