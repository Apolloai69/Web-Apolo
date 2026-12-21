// Estadísticas de una tarjeta: visitas por día, tipo de móvil y reseñas de Google.
//   GET /api/stats?code=juncal  → panel (requiere sesión)
//   GET /api/stats?cron=1       → tarea diaria de Vercel: guarda la foto de reseñas de cada negocio
const { redis, pipeline, hashToObject, send, sameOrigin, readBody, requireAdmin, normalizeCode, madridDay } = require("./_lib");
const { API_KEY, PROVIDER, SERPAPI_MONTHLY, serpapiUsed, intervalDays, refreshReviews } = require("./_reviews");

const DAYS = 30;
const STALE_MS = 6 * 3600 * 1000;

function lastDays(n) {
  const out = [];
  const now = Date.now();
  for (let i = n - 1; i >= 0; i--) out.push(madridDay(new Date(now - i * 86400000)));
  return [...new Set(out)];
}

function cronAllowed(req) {
  const secret = process.env.CRON_SECRET;
  if (secret) return req.headers.authorization === `Bearer ${secret}`;
  return /vercel-cron/i.test(String(req.headers["user-agent"] || ""));
}

async function runCron(res) {
  if (!API_KEY) return send(res, 200, { ok: true, skipped: "sin SERPAPI_KEY ni GOOGLE_MAPS_API_KEY" });
  const codes = (await redis("SMEMBERS", "codes")) || [];
  const rows = await pipeline(codes.map((c) => ["HMGET", `client:${c}`, "place_id", "reviews_checked_at", "active"]));
  const tracked = rows.filter((r) => r && r[0] && r[2] !== "0").length;
  const every = intervalDays(tracked);
  // Los que llevan más tiempo sin consultar, primero.
  const order = codes.map((c, i) => i).sort((a, b) => String((rows[a] || [])[1] || "").localeCompare(String((rows[b] || [])[1] || "")));
  let done = 0;
  for (const i of order) {
    const [pid, checked, active] = rows[i] || [];
    if (!pid || active === "0") continue;
    if (checked && Date.now() - Date.parse(checked) < (every * 24 - 4) * 3600 * 1000) continue;
    try {
      await refreshReviews(codes[i], pid);
      done++;
    } catch (e) {
      console.error(codes[i], e.message);
    }
  }
  return send(res, 200, { ok: true, updated: done, every_days: every });
}

// Serie diaria desde el día de alta hasta hoy: los días sin foto repiten la anterior.
function dailySeries(historyHash, base, baseAt) {
  const snaps = Object.entries(hashToObject(historyHash) || {})
    .map(([day, v]) => {
      const [count, rating] = String(v).split("|");
      return { day, count: Number(count), rating: Number(rating) };
    })
    .sort((a, b) => a.day.localeCompare(b.day));
  if (!snaps.length) return [];
  const start = baseAt ? madridDay(new Date(baseAt)) : snaps[0].day;
  const today = madridDay();
  const out = [];
  let i = 0;
  let last = base !== null ? { count: base, rating: snaps[0].rating } : null;
  for (let t = Date.parse(start + "T12:00:00Z"); ; t += 86400000) {
    const day = new Date(t).toISOString().slice(0, 10);
    if (day > today || out.length > 730) break;
    while (i < snaps.length && snaps[i].day <= day) last = snaps[i++];
    if (!last) continue;
    const prev = out.length ? out[out.length - 1].count : base !== null ? base : last.count;
    out.push({ day, count: last.count, rating: last.rating, generated: base !== null ? Math.max(0, last.count - base) : 0, new: Math.max(0, last.count - prev) });
  }
  return out;
}

function parseNewReviews(hash) {
  return Object.values(hashToObject(hash) || {})
    .map((v) => {
      const [stars, time] = String(v).split("|");
      return { stars: Number(stars), time };
    })
    .sort((a, b) => b.time.localeCompare(a.time));
}

function starsBreakdown(list) {
  const out = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  list.forEach((r) => { if (out[r.stars] !== undefined) out[r.stars]++; });
  return out;
}

// Todos los clientes juntos, día a día.
async function overview(res) {
  const codes = (await redis("SMEMBERS", "codes")) || [];
  const rows = await pipeline(codes.flatMap((c) => [
    ["HMGET", `client:${c}`, "name", "reviews_base", "reviews_base_at", "reviews_count", "reviews_rating"],
    ["HGETALL", `reviews:${c}`],
    ["HGETALL", `newrev:${c}`],
  ]));
  const byDay = {};
  const clients = [];
  let newReviews = [];
  for (let k = 0; k < codes.length; k++) {
    const [name, base, baseAt, count, rating] = rows[k * 3] || [];
    if (!baseAt) continue;
    const series = dailySeries(rows[k * 3 + 1], base === null ? null : Number(base), baseAt);
    series.forEach((p) => {
      const d = byDay[p.day] || (byDay[p.day] = { day: p.day, generated: 0, new: 0, ratingSum: 0, n: 0, reviews: 0 });
      d.generated += p.generated;
      d.new += p.new;
      d.reviews += p.count;
      d.ratingSum += p.rating;
      d.n++;
    });
    newReviews = newReviews.concat(parseNewReviews(rows[k * 3 + 2]));
    clients.push({ slug: codes[k], name: name || codes[k], count: Number(count || 0), rating: Number(rating || 0), generated: Math.max(0, Number(count || 0) - Number(base || 0)) });
  }
  const days = Object.values(byDay)
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((d) => ({ day: d.day, generated: d.generated, new: d.new, reviews: d.reviews, rating: d.n ? Math.round((d.ratingSum / d.n) * 100) / 100 : null, clients: d.n }));
  return send(res, 200, {
    hasKey: !!API_KEY,
    source: await sourceInfo(),
    days,
    clients: clients.sort((a, b) => b.generated - a.generated),
    new_reviews: { count: newReviews.length, stars: starsBreakdown(newReviews), avg: newReviews.length ? Math.round((newReviews.reduce((s, r) => s + r.stars, 0) / newReviews.length) * 100) / 100 : null },
  });
}

// Apuntar a mano el número de reseñas y la nota (sin SerpApi ni Google Cloud).
async function manualEntry(req, res) {
  if (!sameOrigin(req)) return send(res, 403, { error: "Origen no permitido" });
  if (!(await requireAdmin(req, res))) return;
  const code = normalizeCode(req.query.code);
  if (!(await redis("SISMEMBER", "codes", code))) return send(res, 404, { error: "No existe esa tarjeta." });
  const body = await readBody(req);
  const count = Math.floor(Number(body.count));
  const rating = Number(String(body.rating || "").replace(",", "."));
  if (!(count >= 0) || !(rating >= 1 && rating <= 5)) return send(res, 400, { error: "Pon el número de reseñas y una nota entre 1 y 5." });
  await refreshReviews(code, null, { count, rating: Math.round(rating * 10) / 10, reviews: [] });
  return send(res, 200, { ok: true });
}

async function sourceInfo() {
  if (PROVIDER !== "serpapi") return { provider: PROVIDER || "manual" };
  return { provider: PROVIDER, used: await serpapiUsed(), monthly: SERPAPI_MONTHLY };
}

module.exports = async (req, res) => {
  try {
    if (req.method === "POST") return manualEntry(req, res);
    if (req.method !== "GET") return send(res, 405, { error: "Método no permitido" });
    if (req.query.cron) {
      if (!cronAllowed(req)) return send(res, 401, { error: "No autorizado" });
      return runCron(res);
    }
    if (!(await requireAdmin(req, res))) return;
    if (req.query.all) return overview(res);
    const code = normalizeCode(req.query.code);
    let c = hashToObject(await redis("HGETALL", `client:${code}`));
    if (!c) return send(res, 404, { error: "No existe esa tarjeta." });

    let reviewError = null;
    const stale = !c.reviews_checked_at || (PROVIDER === "google" && Date.now() - Date.parse(c.reviews_checked_at) > STALE_MS);
    if (c.place_id && API_KEY && stale) {
      try {
        await refreshReviews(code, c.place_id);
        c = hashToObject(await redis("HGETALL", `client:${code}`));
      } catch (e) {
        reviewError = e.message;
      }
    }

    const days = lastDays(DAYS);
    const [scanVals, history, newrev] = await pipeline([
      ["HMGET", `scans:${code}`, ...days],
      ["HGETALL", `reviews:${code}`],
      ["HGETALL", `newrev:${code}`],
    ]);
    const num = (v) => (v === undefined || v === null || v === "" ? null : Number(v));
    const count = num(c.reviews_count);
    const base = num(c.reviews_base);
    const hist = dailySeries(history, base, c.reviews_base_at);
    const fresh = parseNewReviews(newrev);
    return send(res, 200, {
      scans: {
        total: Number(c.scans_qr || 0) + Number(c.scans_nfc || 0) + Number(c.scans_link || 0),
        ios: Number(c.scans_ios || 0),
        android: Number(c.scans_android || 0),
        otros: Number(c.scans_otros || 0),
        days: days.map((d, i) => ({ day: d, n: Number((scanVals || [])[i] || 0) })),
      },
      reviews: {
        hasKey: !!API_KEY,
        source: await sourceInfo(),
        place_id: c.place_id || "",
        count,
        rating: num(c.reviews_rating),
        base,
        base_rating: num(c.reviews_base_rating),
        base_at: c.reviews_base_at || null,
        checked_at: c.reviews_checked_at || null,
        generated: count !== null && base !== null ? Math.max(0, count - base) : null,
        history: hist,
        new_reviews: { list: fresh.slice(0, 50), stars: starsBreakdown(fresh), count: fresh.length },
        error: reviewError,
      },
    });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: e.message || "Error del servidor" });
  }
};
