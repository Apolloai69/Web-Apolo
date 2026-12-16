// Estadísticas de una tarjeta: visitas por día, tipo de móvil y reseñas de Google.
//   GET /api/stats?code=juncal  → panel (requiere sesión)
//   GET /api/stats?cron=1       → tarea diaria de Vercel: guarda la foto de reseñas de cada negocio
const { redis, pipeline, hashToObject, send, requireAdmin, normalizeCode, madridDay } = require("./_lib");
const { API_KEY, refreshReviews } = require("./_reviews");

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
  if (!API_KEY) return send(res, 200, { ok: true, skipped: "sin GOOGLE_MAPS_API_KEY" });
  const codes = (await redis("SMEMBERS", "codes")) || [];
  const rows = await pipeline(codes.map((c) => ["HMGET", `client:${c}`, "place_id", "reviews_checked_at", "active"]));
  let done = 0;
  for (let i = 0; i < codes.length; i++) {
    const [pid, checked, active] = rows[i] || [];
    if (!pid || active === "0") continue;
    if (checked && Date.now() - Date.parse(checked) < 20 * 3600 * 1000) continue;
    try {
      await refreshReviews(codes[i], pid);
      done++;
    } catch (e) {
      console.error(codes[i], e.message);
    }
  }
  return send(res, 200, { ok: true, updated: done });
}

module.exports = async (req, res) => {
  try {
    if (req.method !== "GET") return send(res, 405, { error: "Método no permitido" });
    if (req.query.cron) {
      if (!cronAllowed(req)) return send(res, 401, { error: "No autorizado" });
      return runCron(res);
    }
    if (!(await requireAdmin(req, res))) return;
    const code = normalizeCode(req.query.code);
    let c = hashToObject(await redis("HGETALL", `client:${code}`));
    if (!c) return send(res, 404, { error: "No existe esa tarjeta." });

    let reviewError = null;
    if (c.place_id && API_KEY && (!c.reviews_checked_at || Date.now() - Date.parse(c.reviews_checked_at) > STALE_MS)) {
      try {
        await refreshReviews(code, c.place_id);
        c = hashToObject(await redis("HGETALL", `client:${code}`));
      } catch (e) {
        reviewError = e.message;
      }
    }

    const days = lastDays(DAYS);
    const [scanVals, history] = await pipeline([
      ["HMGET", `scans:${code}`, ...days],
      ["HGETALL", `reviews:${code}`],
    ]);
    const hist = Object.entries(hashToObject(history) || {})
      .map(([day, v]) => {
        const [count, rating] = String(v).split("|");
        return { day, count: Number(count), rating: Number(rating) };
      })
      .sort((a, b) => a.day.localeCompare(b.day))
      .slice(-120);

    const num = (v) => (v === undefined || v === null || v === "" ? null : Number(v));
    const count = num(c.reviews_count);
    const base = num(c.reviews_base);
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
        place_id: c.place_id || "",
        count,
        rating: num(c.reviews_rating),
        base,
        base_rating: num(c.reviews_base_rating),
        base_at: c.reviews_base_at || null,
        checked_at: c.reviews_checked_at || null,
        generated: count !== null && base !== null ? Math.max(0, count - base) : null,
        history: hist,
        error: reviewError,
      },
    });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: e.message || "Error del servidor" });
  }
};
