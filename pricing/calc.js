/* Quote sums for The Lakes Gardener. No prices live here: they come from the database
   (price_list), already adjusted for April increases, markup and zone. Everything is ex VAT
   until quote() works out what the client sees. */
(function (root) {
  const p2 = n => Math.round((n + Math.sign(n) * 1e-9) * 100) / 100;
  const up = n => Math.ceil(n - 1e-9);
  const num = n => Number.isFinite(+n) ? +n : 0;

  // Quantity in the item's own unit. i = what was drawn or typed in.
  // i.m3 or i.tonnes can be given for anything sold by volume or weight.
  function quantity(item, i, ctx) {
    switch (item.measure_type) {
      case 'area': return num(i.area);
      case 'length': return num(i.length);
      case 'length_x_height': return num(i.length) * num(i.height);
      case 'volume': return i.tonnes != null ? num(i.tonnes) / ctx.density : i.m3 != null ? num(i.m3) : num(i.area) * num(i.depthMm) / 1000;
      case 'weight': return i.tonnes != null ? num(i.tonnes) : (i.m3 != null ? num(i.m3) : num(i.area) * num(i.depthMm) / 1000) * ctx.density;
      case 'each': return item.code === '88' && i.m3 != null ? bags(i.m3, ctx) : num(i.count);
      default: return num(i.count); // fixed: weeks or jobs
    }
  }
  const bags = (m3, ctx) => up(num(m3) / ctx.bagM3);
  const bagsToM3 = (n, ctx) => num(n) * ctx.bagM3;

  // Does this item send material off site? 41 and 42 dig, but the soil stays on site.
  const digs = item => item.includes_skip_disposal || (item.category === 'Bases');

  // Skips to order for a dug volume. ground = dry | normal | wet
  function skips(dugM3, ground, ctx) {
    const d = num(dugM3); if (d <= 0) return { loose: 0, count: 0 };
    const loose = d * (1 + ctx.bulking[ground] / 100);
    const byVol = up(loose / ctx.skipM3);
    const byWeight = ctx.skipMaxTonnes ? up(d * ctx.density / ctx.skipMaxTonnes) : 0;
    return { loose: p2(loose), count: Math.max(byVol, byWeight) };
  }

  // Steps: the rate covers 170 mm risers; taller ones cost more, shorter ones less.
  function steps(item, s) {
    return p2(num(s.treadArea) * item.price + (num(s.riserMm) / 1000 - 0.17) * num(s.width) * num(s.risers) * num(item.riser_price));
  }

  // Single plants. Spread is the top of the size band; trees need a manual price.
  const BANDS = { small: { label: 'Small (up to 1 m)', spread: 1 }, medium: { label: 'Medium (1–2 m)', spread: 2 }, large: { label: 'Large (2–4 m)', spread: 4 }, tree: { label: 'Tree (4 m+)', spread: null } };
  function plant(action, band, clearancePrice, ctx, treePrice) {
    if (action === 'existing') return 0;
    if (band === 'tree' && !(num(treePrice) > 0)) return null; // price still needed
    const full = band === 'tree' ? num(treePrice) : Math.PI * (BANDS[band].spread / 2) ** 2 * clearancePrice;
    return p2(action === 'renovate' ? full * ctx.renovatePct / 100 : full);
  }

  // Client-facing totals. lines: [{name, amount (ex VAT)}]; fixed zone charges go in as their own lines.
  function quote(lines, type, ctx) {
    const rate = ctx.vatRegistered ? ctx.vatPct / 100 : 0, inc = type === 'residential';
    const shown = lines.map(l => ({ ...l, shown: p2(l.amount * (inc ? 1 + rate : 1)) }));
    const sum = p2(shown.reduce((a, l) => a + l.shown, 0));
    const vat = inc ? 0 : p2(sum * rate);
    return { lines: shown, subtotal: sum, vat, total: p2(sum + vat), includesVat: inc && rate > 0 };
  }

  // What changed between an earlier quote and this one, with the reason. why = 'gone' when a line has been taken out.
  function compare(before, after) {
    const list = lines => { const n = {}; return new Map(lines.map(l => { const k = l.id || l.name; n[k] = (n[k] || 0) + 1; return [k + '#' + n[k], l] })) };
    const a = list(before), b = list(after), out = [], gbp = n => '£' + num(n).toFixed(2);
    new Set([...b.keys(), ...a.keys()]).forEach(k => {
      const x = a.get(k), y = b.get(k), diff = p2((y ? y.shown : 0) - (x ? x.shown : 0)), why = [];
      if (!x) why.push('Added'); else if (!y) why.push('gone'); else {
        if (x.name !== y.name) why.push('Was ' + x.name);
        if (x.qty !== y.qty || x.unit !== y.unit) why.push(`${x.qty} ${x.unit} is now ${y.qty} ${y.unit}`);
        if (x.name === y.name && x.rate != null && y.rate != null && x.rate !== y.rate) why.push(`Rate ${gbp(x.rate)} is now ${gbp(y.rate)} (April increase, markup, zone or VAT)`);
        if (!why.length && diff) why.push('Price changed');
      }
      if (why.length) out.push({ id: (y || x).id, name: (y || x).name, diff, why: why.join('. ') });
    });
    return out;
  }

  // Work types for the survey, and which rate card categories go in each. Custom items name their type directly.
  const WORK = {
    'Hard surfaces': ['Paving', 'Driveways', 'Bases', 'Decking', 'Steps'],
    'Borders and planting': ['Soft landscaping', 'Planting'],
    'Lawns': ['Lawns'],
    'Clearance and removal': ['Clearance', 'Earthworks'],
    'Renovation and maintenance': ['Finishes'],
    'Maintenance': [], // your own items only, priced per visit
    'Boundaries': ['Fencing', 'Walls', 'Edging'],
    'Drainage, irrigation, lighting and services': ['Drainage', 'Irrigation', 'Services', 'Water features'],
    'Site costs': ['Site']
  };
  // Items that belong somewhere other than their category: topsoil, fence painting, driveway edging.
  const MOVED = { 87: 'Borders and planting', 88: 'Borders and planting', 61: 'Renovation and maintenance', 36: 'Boundaries' };
  const workType = it => MOVED[it.code] || (WORK[it.category] ? it.category : Object.keys(WORK).find(t => WORK[t].includes(it.category))) || 'Site costs';

  // Maintenance: how often, which months (m1 to m2), and the visits that makes. j = {freq, times, m1, m2}
  const FREQ = { weekly: 'Weekly', fortnightly: 'Fortnightly', monthly: 'Monthly', custom: 'Set number a year' }, MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const inSeason = (j, m) => +j.m1 <= +j.m2 ? m >= +j.m1 && m <= +j.m2 : m >= +j.m1 || m <= +j.m2; // October to March goes over new year
  function visits(j) {
    const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].filter((d, n) => inSeason(j, n + 1));
    return j.freq === 'custom' ? Math.max(0, Math.min(52, Math.floor(num(j.times)))) : j.freq === 'monthly' ? days.length : Math.floor(days.reduce((a, d) => a + d, 0) / (j.freq === 'weekly' ? 7 : 14));
  }
  const usually = name => /hedge|prun/i.test(name) ? { freq: 'custom', times: 1, m1: 9, m2: 2 } : /lea(f|ves)/i.test(name) ? { freq: 'monthly', times: '', m1: 10, m2: 12 } : /weed/i.test(name) ? { freq: 'monthly', times: '', m1: 3, m2: 10 } : { freq: 'fortnightly', times: '', m1: 3, m2: 10 };
  const season = j => +j.m1 === 1 && +j.m2 === 12 ? 'all year' : MONTHS[j.m1 - 1] + (+j.m1 === +j.m2 ? '' : ' to ' + MONTHS[j.m2 - 1]);
  // Dates for the next 12 months, all on the same weekday as the first visit
  function jobDates(j, first) {
    const n = visits(j), grid = [], [y, m, d] = first.split('-').map(Number);
    for (let k = 0; k < 52; k++) { const t = new Date(Date.UTC(y, m - 1, d + k * 7)); if (inSeason(j, t.getUTCMonth() + 1)) grid.push({ k, m: t.getUTCMonth(), d: t.toISOString().slice(0, 10) }) }
    const even = grid.filter(g => g.k % 2 === 0), seen = new Set();
    const got = j.freq === 'weekly' ? grid : j.freq === 'fortnightly' ? even : j.freq === 'monthly' ? even.filter(g => !seen.has(g.m) && seen.add(g.m))
      : n > even.length ? grid : Array.from({ length: n }, (_, i) => even[Math.floor(i * even.length / n)]);
    return got.slice(0, n).map(g => g.d);
  }

  // Contract small print. Until a first April increase is set there is no % to quote.
  const footer = ctx => ctx.increasePct == null ? 'Prices are reviewed every April to cover increased costs and inflation.'
    : `Prices are reviewed every April and rise by ${ctx.increasePct}% to cover increased costs and inflation.`;

  // Which drawn zone a site pin falls in. point = [lat, lng]
  function zoneAt(point, zones) {
    return (zones || []).find(z => { const b = z.boundary; if (!b || b.length < 3) return false; let hit = false;
      for (let i = 0, j = b.length - 1; i < b.length; j = i++) if ((b[i][0] > point[0]) !== (b[j][0] > point[0]) && point[1] < (b[j][1] - b[i][1]) * (point[0] - b[i][0]) / (b[j][0] - b[i][0]) + b[i][1]) hit = !hit;
      return hit }) || null;
  }
  // Every open page shares one sign-in lock. If a phone pauses another page while it holds the lock, this one would wait forever, so it carries on after 2 seconds.
  let stuck = false;
  root.signInLock = (name, wait, fn) => new Promise((ok, no) => {
    let ran = false; const go = () => { if (ran) return; ran = true; return Promise.resolve().then(fn).then(ok, no) }, t = setTimeout(() => { stuck = true; go() }, stuck ? 0 : 2000);
    if (!root.navigator || !navigator.locks) { clearTimeout(t); go() } else navigator.locks.request(name, () => { clearTimeout(t); stuck = false; return go() }).catch(() => go());
  });
  root.CALC = { p2, quantity, bags, bagsToM3, digs, skips, steps, plant, BANDS, quote, compare, footer, zoneAt, WORK, workType, FREQ, MONTHS, visits, usually, season, jobDates };
})(typeof window === 'undefined' ? globalThis : window);
