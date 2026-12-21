// Redirección de cada tarjeta: /r/código (el mismo enlace en el QR y en el chip NFC).
const { redis, pipeline, hashToObject, normalizeCode, currentAdmin, madridDay, FALLBACK_URL } = require("./_lib");

function deviceOf(req) {
  const ua = String(req.headers["user-agent"] || "");
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "otros";
}

module.exports = async (req, res) => {
  const code = normalizeCode(req.query.code);
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  let target = FALLBACK_URL;
  try {
    const c = hashToObject(await redis("HGETALL", `client:${code}`));
    if (c && !c.destination && (await currentAdmin(req))) {
      // Tarjeta libre escaneada por Apolo con sesión abierta: abre el panel en ella.
      target = `/crm/?tarjeta=${encodeURIComponent(code)}`;
    } else if (c && c.active !== "0" && c.destination) {
      target = c.destination;
      // Contador total, por día (hora de Madrid) y por tipo de móvil.
      await pipeline([
        ["HINCRBY", `client:${code}`, "scans_link", 1],
        ["HINCRBY", `client:${code}`, `scans_${deviceOf(req)}`, 1],
        ["HSET", `client:${code}`, "last_scan", new Date().toISOString()],
        ["HINCRBY", `scans:${code}`, madridDay(), 1],
      ]).catch(() => null);
    }
  } catch (e) {
    console.error(e);
  }
  res.statusCode = 302;
  res.setHeader("Location", target);
  res.end();
};
