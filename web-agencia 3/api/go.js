// Redirección de cada tarjeta: /r/código (el mismo enlace en el QR y en el chip NFC).
const { redis, pipeline, hashToObject, normalizeCode, currentAdmin, FALLBACK_URL } = require("./_lib");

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
      await pipeline([
        ["HINCRBY", `client:${code}`, "scans_link", 1],
        ["HSET", `client:${code}`, "last_scan", new Date().toISOString()],
      ]).catch(() => null);
    }
  } catch (e) {
    console.error(e);
  }
  res.statusCode = 302;
  res.setHeader("Location", target);
  res.end();
};
