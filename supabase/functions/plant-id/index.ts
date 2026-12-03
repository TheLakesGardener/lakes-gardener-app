// Identifies a plant from a photo for the signed-in owner or their team.
// Keeps the Pl@ntNet API key on the server (secret PLANTNET_API_KEY), never in the app.
// Free Pl@ntNet plan: up to 500 identifications a day, commercial use allowed, credit line required in the app.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Pl@ntNet reference photos for a match: up to 6, one of each part first (leaf, flower, whole plant, fruit, bark),
// only from Pl@ntNet's own image server, with the photographer credit the licence asks for.
const ORDER = ["leaf", "flower", "habit", "fruit", "bark"];
const okUrl = (u: unknown) => typeof u === "string" && /^https:\/\/bs\.plantnet\.org\/[\w\/.\-]+$/.test(u) ? u : "";
function refImages(list: any): { organ: string; s: string; m: string; credit: string }[] {
  const all = (Array.isArray(list) ? list : []).map((i: any) => ({
    organ: ORDER.includes(i?.organ) ? i.organ : "other",
    s: okUrl(i?.url?.s) || okUrl(i?.url?.m),
    m: okUrl(i?.url?.m) || okUrl(i?.url?.o),
    credit: String(i?.citation || [i?.author, i?.license].filter(Boolean).join(", ") || "Pl@ntNet").slice(0, 200),
  })).filter((i) => i.s && i.m);
  const rank = (o: string) => (ORDER.indexOf(o) + 6) % 6;
  const firsts = ORDER.map((o) => all.find((i) => i.organ === o)).filter(Boolean) as typeof all;
  const rest = all.filter((i) => !firsts.includes(i)).sort((a, b) => rank(a.organ) - rank(b.organ));
  return [...firsts, ...rest].slice(0, 6);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "Method not allowed" });
  // Read the photos first, so the request is never left half-read (a half-read upload can hang until the 150 s limit).
  let body: any;
  try { body = await req.json(); } catch { return json(400, { error: "Bad request" }); }
  try {
  const url = Deno.env.get("SUPABASE_URL")!;
  const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json(401, { error: "Please sign in again" });
  const { data: owner } = await userClient.rpc("sp_owner");
  if (!owner) return json(403, { error: "This login isn't set up for a business yet" });

  const key = Deno.env.get("PLANTNET_API_KEY");
  if (!key) return json(503, { error: "not_configured", message: "Plant ID isn't switched on yet: add the Pl@ntNet API key." });

  const images: string[] = Array.isArray(body?.images) ? body.images.slice(0, 5) : [];
  const organs: string[] = Array.isArray(body?.organs) ? body.organs : [];
  if (!images.length) return json(400, { error: "Add a photo first" });

  const form = new FormData();
  images.forEach((b64, i) => {
    const raw = Uint8Array.from(atob(String(b64).replace(/^data:[^,]+,/, "")), (c) => c.charCodeAt(0));
    if (raw.length > 6_000_000) throw new Error("Photo too large");
    form.append("images", new Blob([raw], { type: "image/jpeg" }), `p${i}.jpg`);
    form.append("organs", ["leaf", "flower", "fruit", "bark", "auto"].includes(organs[i]) ? organs[i] : "auto");
  });
  const api = `https://my-api.plantnet.org/v2/identify/all?api-key=${encodeURIComponent(key)}&lang=en&nb-results=5&include-related-images=true`;
  let r: Response;
  try { r = await fetch(api, { method: "POST", body: form, signal: AbortSignal.timeout(30_000) }); }
  catch { return json(504, { error: "Plant ID took too long to answer, try again" }); }
  if (r.status === 404) return json(200, { results: [] }); // Pl@ntNet: no match
  if (!r.ok) return json(502, { error: "Plant ID service is busy, try again", status: r.status });
  const d = await r.json();
  const results = (d.results ?? []).slice(0, 5).map((x: any) => ({
    score: Math.round((x.score ?? 0) * 100),
    name: x.species?.scientificNameWithoutAuthor ?? "",
    genus: x.species?.genus?.scientificNameWithoutAuthor ?? "",
    family: x.species?.family?.scientificNameWithoutAuthor ?? "",
    common: (x.species?.commonNames ?? []).slice(0, 3),
    images: refImages(x.images),
  }));
  return json(200, { results, remaining: d.remainingIdentificationRequests ?? null });
  } catch (e) {
    console.error(e);
    return json(500, { error: e instanceof Error && e.message === "Photo too large" ? "Photo too large" : "Plant ID went wrong, try again" });
  }
});
