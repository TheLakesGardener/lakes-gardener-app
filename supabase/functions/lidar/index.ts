// Ground heights for the survey page, from the Environment Agency's LIDAR Composite (Open Government Licence).
// The first time a 500 m square is needed it is fetched from the EA, squeezed small and kept in the private
// "lidar" storage bucket, in a folder for its 5 km tile. After that it comes from our own storage.
//   { e, n }    -> one square (500 m grid reference of its south-west corner), as bytes
//   { tile: [e, n] } -> saves the next 1 km of that 5 km tile, returns { done, total }
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { four, square } from "./core.js";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const MAX_STORED = 800_000_000; // stop before the free plan's 1 GB is full

const tileOf = (x: number) => Math.floor(x / 5000) * 5000;
const folder = (e: number, n: number) => `v1/${tileOf(e)}_${tileOf(n)}`;
const okRef = (e: unknown, n: unknown, step: number) => Number.isInteger(e) && Number.isInteger(n) && !((e as number) % step) && !((n as number) % step)
  && (e as number) >= 80000 && (e as number) < 656000 && (n as number) >= 4000 && (n as number) < 665000;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  let body: any;
  try { body = await req.json(); } catch { return json(400, { error: "Bad request" }); }
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const user = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    // The preload job has its own short-lived key and can only save tiles
    const job = Array.isArray(body?.tile) && typeof body.key === "string" && (await admin.rpc("lidar_job_ok", { k: body.key })).data === true;
    if (!job && !(await user.rpc("sp_owner")).data) return json(403, { error: "Please sign in again" });
    const store = admin.storage.from("lidar");
    const room = async () => { const { data, error } = await admin.rpc("storage_used"); return !error && Number(data) < MAX_STORED; };
    const save = (e: number, n: number, b: Uint8Array) => store.upload(`${folder(e, n)}/${e}_${n}.bin`, b, { upsert: true, contentType: "application/octet-stream" });

    if (Array.isArray(body?.tile)) {
      const [e, n] = body.tile;
      if (!okRef(e, n, 5000)) return json(400, { error: "Bad request" });
      const { data: have, error } = await store.list(folder(e, n), { limit: 200 });
      if (error) throw error;
      const names = new Set((have ?? []).map((f: any) => f.name)), want: number[][] = [];
      for (let i = 0; i < 100; i++) { const a = e + i % 10 * 500, b = n + Math.floor(i / 10) * 500; if (!names.has(`${a}_${b}.bin`)) want.push([a, b]); }
      if (!want.length) return json(200, { done: 100, total: 100 });
      if (!await room()) return json(200, { done: names.size, total: 100, full: true });
      let saved = 0;
      const [a, b] = want[0].map((x) => Math.floor(x / 1000) * 1000);
      for (const [x, y, bytes] of await four(a, b)) { const r = await save(x, y, bytes); if (r.error) throw r.error; if (!names.has(`${x}_${y}.bin`)) saved++; }
      return json(200, { done: names.size + saved, total: 100 });
    }

    const { e, n } = body ?? {};
    if (!okRef(e, n, 500)) return json(400, { error: "Bad request" });
    const kept = await store.download(`${folder(e, n)}/${e}_${n}.bin`);
    let bytes: Uint8Array;
    if (kept.data) bytes = new Uint8Array(await kept.data.arrayBuffer());
    else { bytes = await square(e, n); if (await room()) await save(e, n, bytes); }
    return new Response(bytes, { headers: { ...cors, "Content-Type": "application/octet-stream" } });
  } catch (x) {
    console.error(x);
    return json(502, { error: "Heights aren't available right now, try again" });
  }
});
