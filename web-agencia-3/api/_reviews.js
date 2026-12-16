// Nota y número de reseñas de Google de cada negocio (Places API New).
// Necesita GOOGLE_MAPS_API_KEY en Vercel. Sin clave, el resto del CRM funciona igual.
const { redis, pipeline, hashToObject, madridDay } = require("./_lib");

const API_KEY = process.env.GOOGLE_MAPS_API_KEY || process.env.GOOGLE_PLACES_API_KEY || "";

// Saca el Place ID de un enlace de reseña del tipo search.google.com/local/writereview?placeid=…
function placeIdFromDestination(url) {
  const m = String(url || "").match(/[?&]placeid=(ChIJ[A-Za-z0-9_-]{10,})/);
  return m ? m[1] : "";
}

async function fetchRating(placeId) {
  const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
    headers: { "X-Goog-Api-Key": API_KEY, "X-Goog-FieldMask": "rating,userRatingCount" },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data.error && data.error.message) || `Google respondió ${res.status}`);
  return { count: Number(data.userRatingCount || 0), rating: Number(data.rating || 0) };
}

// Consulta Google y guarda la foto del día. La primera foto es la base:
// "reseñas generadas" = reseñas de hoy − reseñas el día que se asignó la tarjeta.
async function refreshReviews(code, placeId) {
  if (!API_KEY || !placeId) return null;
  const { count, rating } = await fetchRating(placeId);
  const now = new Date().toISOString();
  const c = hashToObject(await redis("HGETALL", `client:${code}`)) || {};
  const cmds = [
    ["HSET", `reviews:${code}`, madridDay(), `${count}|${rating}`],
    ["HSET", `client:${code}`, "reviews_count", count, "reviews_rating", rating, "reviews_checked_at", now],
  ];
  if (!c.reviews_base_at) cmds.push(["HSET", `client:${code}`, "reviews_base", count, "reviews_base_rating", rating, "reviews_base_at", now]);
  await pipeline(cmds);
  return { count, rating };
}

module.exports = { API_KEY, placeIdFromDestination, refreshReviews };
