// One 500 m square of Environment Agency heights, squeezed small. Used by this function, and by the survey page if the function can't be reached.
const EA = "https://environment.data.gov.uk/spatialdata/";
const GROUND = EA + "lidar-composite-digital-terrain-model-dtm-1m/wcs?CoverageId=13787b9a-26a4-4775-8523-806d13af58fc__Lidar_Composite_Elevation_DTM_1m";
const SURFACE = EA + "lidar-composite-digital-surface-model-first-return-dsm-1m/wcs?CoverageId=df4e3ec3-315e-48aa-aaaf-b5ae74d7b2bb__Lidar_Composite_Elevation_FZ_DSM_1m";
const through = async (data, s) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(s)).arrayBuffer());

// The EA allows about 20 requests a minute, so wait and try again when it says no
async function ask(url) {
  for (let i = 1; ; i++) {
    const r = await fetch(url, { signal: AbortSignal.timeout(40_000) }).catch((x) => ({ status: x.message })); // browsers hide the "too many" reply
    if (r.ok && (r.headers.get("content-type") ?? "").includes("tiff")) return r;
    await r.body?.cancel();
    if (i === 4) throw new Error("EA " + r.status);
    await new Promise((ok) => setTimeout(ok, i * 6000));
  }
}

// Heights in metres for a square `size` metres wide, north row first
async function heights(url, e, n, size) {
  const r = await ask(`${url}&service=WCS&version=2.0.1&request=GetCoverage&format=image/tiff&geotiff:compression=Deflate&subset=E(${e},${e + size})&subset=N(${n},${n + size})`);
  const buf = await r.arrayBuffer(), v = new DataView(buf), le = v.getUint16(0) === 0x4949, tags = {};
  const dir = v.getUint32(4, le);
  for (let i = 0; i < v.getUint16(dir, le); i++) {
    const p = dir + 2 + i * 12, type = v.getUint16(p + 2, le), count = v.getUint32(p + 4, le);
    if (type !== 3 && type !== 4) continue;
    const size = type === 3 ? 2 : 4, at = size * count > 4 ? v.getUint32(p + 8, le) : p + 8;
    tags[v.getUint16(p, le)] = Array.from({ length: count }, (_, k) => size === 2 ? v.getUint16(at + k * 2, le) : v.getUint32(at + k * 4, le));
  }
  const [w, h, tw, th] = [256, 257, 322, 323].map((t) => tags[t]?.[0]);
  if (w !== size || h !== size || !tw || tags[317]?.[0] > 1) throw new Error("EA sent an unexpected format");
  const out = new Float32Array(size * size), across = Math.ceil(w / tw);
  for (let i = 0; i < tags[324].length; i++) {
    let part = new Uint8Array(buf, tags[324][i], tags[325][i]);
    if (tags[259][0] !== 1) part = await through(part, new DecompressionStream("deflate"));
    const d = new DataView(part.buffer, part.byteOffset, part.byteLength), x0 = (i % across) * tw, y0 = Math.floor(i / across) * th;
    for (let y = y0; y < Math.min(h, y0 + th); y++) for (let x = x0; x < Math.min(w, x0 + tw); x++) out[y * w + x] = d.getFloat32(((y - y0) * tw + x - x0) * 4, le);
  }
  return out;
}

// Ground in 5 cm steps every metre (two bytes each), then the tallest thing in each 2 m square in 20 cm steps (one byte).
const both = (e, n, size) => Promise.all([heights(GROUND, e, n, size), heights(SURFACE, e, n, size)]);
export const square = async (e, n) => pack(...await both(e, n, 500));
// Four squares in one go: [[e, n, bytes], …] for a 1 km square
export async function four(e, n) {
  const all = await both(e, n, 1000), out = [];
  for (const x of [0, 500]) for (const y of [0, 500]) {
    const cut = all.map((h) => { const c = new Float32Array(250_000); for (let j = 0; j < 500; j++) { const at = (500 - y + j) * 1000 + x; c.set(h.subarray(at, at + 500), j * 500); } return c; });
    out.push([e + x, n + y, await pack(...cut)]);
  }
  return out;
}
function pack(g, s) {
  const raw = new Uint8Array(562_500), q = new Int32Array(250_000), bad = (x) => !(x > -100 && x < 2000);
  for (let i = 0; i < 250_000; i++) q[i] = bad(g[i]) ? -32768 : Math.round(g[i] / 0.05);
  for (let y = 0, i = 0; y < 500; y++) for (let x = 0; x < 500; x++, i++) {
    const guess = x && y ? q[i - 1] + q[i - 500] - q[i - 501] : x ? q[i - 1] : y ? q[i - 500] : 0;
    const d = (q[i] - guess) << 16 >> 16, z = (d << 1 ^ d >> 31) & 0xffff;
    raw[i] = z & 255; raw[250_000 + i] = z >> 8;
  }
  for (let y = 0; y < 250; y++) {
    let last = 0;
    for (let x = 0; x < 250; x++) {
      let top = 0;
      for (const k of [0, 1, 500, 501]) { const i = y * 1000 + x * 2 + k; if (!bad(g[i]) && !bad(s[i])) top = Math.max(top, s[i] - g[i]); }
      const b = Math.min(255, Math.round(top / 0.2));
      raw[500_000 + y * 250 + x] = b - last & 255; last = b;
    }
  }
  return through(raw, new CompressionStream("deflate"));
}

