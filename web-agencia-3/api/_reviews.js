// Nota y número de reseñas de Google de cada negocio.
// Dos fuentes posibles (variables en Vercel):
//  - SERPAPI_KEY: SerpApi, plan gratis de 250 consultas al mes, sin tarjeta.
//    Las consultas se reparten entre los clientes (SERPAPI_MONTHLY, por defecto 240).
//  - GOOGLE_MAPS_API_KEY: Places API (New) de Google Cloud (necesita facturación).
// Sin ninguna, las reseñas se pueden apuntar a mano desde el panel.
const { redis, pipeline, hashToObject, madridDay } = require("./_lib");

const GOOGLE_KEY = process.env.GOOGLE_MAPS_API_KEY || process.env.GOOGLE_PLACES_API_KEY || "";
const SERPAPI_KEY = process.env.SERPAPI_KEY || process.env.SERPAPI_API_KEY || "";
const PROVIDER = GOOGLE_KEY ? "google" : SERPAPI_KEY ? "serpapi" : "";
const API_KEY = PROVIDER;
const SERPAPI_MONTHLY = Math.max(1, Number(process.env.SERPAPI_MONTHLY || 240));

function monthKey() {
  return `serpapi:${madridDay().slice(0, 7)}`;
}

async function serpapiUsed() {
  return Number((await redis("GET", monthKey())) || 0);
}

// Cada cuántos días se puede consultar cada cliente sin pasarse del plan.
function intervalDays(clients) {
  if (PROVIDER !== "serpapi") return 1;
  return Math.max(1, Math.ceil((Math.max(1, clients) * 31) / SERPAPI_MONTHLY));
}

async function fetchSerpapi(placeId) {
  if ((await serpapiUsed()) >= SERPAPI_MONTHLY) throw new Error("Se han gastado las consultas gratis de este mes en SerpApi.");
  const u = new URL("https://serpapi.com/search.json");
  u.searchParams.set("engine", "google_maps");
  u.searchParams.set("type", "place");
  u.searchParams.set("place_id", placeId);
  u.searchParams.set("hl", "es");
  u.searchParams.set("api_key", SERPAPI_KEY);
  await pipeline([["INCR", monthKey()], ["EXPIRE", monthKey(), 40 * 86400]]);
  const res = await fetch(u);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(`SerpApi: ${data.error || res.status}`);
  const p = data.place_results || {};
  if (p.reviews === undefined && p.rating === undefined) throw new Error("SerpApi no ha devuelto la ficha del negocio.");
  return { count: Number(p.reviews || 0), rating: Number(p.rating || 0), reviews: [] };
}

// Saca el Place ID de un enlace de reseña del tipo search.google.com/local/writereview?placeid=…
function placeIdFromDestination(url) {
  const m = String(url || "").match(/[?&]placeid=(ChIJ[A-Za-z0-9_-]{10,})/);
  return m ? m[1] : "";
}

// Google solo da la nota media (con un decimal), el total de reseñas y como mucho
// 5 reseñas sueltas (las que él elige). De esas 5 guardamos las estrellas de las
// que son posteriores a la tarjeta.
async function fetchRating(placeId) {
  if (PROVIDER === "serpapi") return fetchSerpapi(placeId);
  const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=es`, {
    headers: { "X-Goog-Api-Key": GOOGLE_KEY, "X-Goog-FieldMask": "rating,userRatingCount,reviews" },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data.error && data.error.message) || `Google respondió ${res.status}`);
  const reviews = (data.reviews || [])
    .filter((r) => r && r.name && r.publishTime)
    .map((r) => ({ id: r.name, stars: Number(r.rating || 0), time: r.publishTime }));
  return { count: Number(data.userRatingCount || 0), rating: Number(data.rating || 0), reviews };
}

// Consulta Google y guarda la foto del día. La primera foto es la base:
// "reseñas generadas" = reseñas de hoy − reseñas el día que se asignó la tarjeta.
async function refreshReviews(code, placeId, manual) {
  if (!manual && (!API_KEY || !placeId)) return null;
  const { count, rating, reviews } = manual || (await fetchRating(placeId));
  const now = new Date().toISOString();
  const c = hashToObject(await redis("HGETALL", `client:${code}`)) || {};
  const since = c.reviews_base_at || now;
  const fresh = reviews.filter((r) => r.time >= since);
  const cmds = [
    ["HSET", `reviews:${code}`, madridDay(), `${count}|${rating}`],
    ["HSET", `client:${code}`, "reviews_count", count, "reviews_rating", rating, "reviews_checked_at", now],
  ];
  if (fresh.length) cmds.push(["HSET", `newrev:${code}`, ...fresh.flatMap((r) => [r.id, `${r.stars}|${r.time}`])]);
  if (!c.reviews_base_at) cmds.push(["HSET", `client:${code}`, "reviews_base", count, "reviews_base_rating", rating, "reviews_base_at", now]);
  await pipeline(cmds);
  return { count, rating };
}

module.exports = { API_KEY, PROVIDER, SERPAPI_MONTHLY, serpapiUsed, intervalDays, placeIdFromDestination, refreshReviews };
