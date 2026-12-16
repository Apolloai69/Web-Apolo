// Busca un negocio y devuelve su enlace directo para escribir una reseña en Google.
//
// Acepta en `q`:
//  - el nombre exacto del negocio (se busca en Madrid con la Places API de Google;
//    necesita la variable GOOGLE_MAPS_API_KEY en Vercel),
//  - un enlace de Google Maps, también los cortos (maps.app.goo.gl, goo.gl/maps),
//  - un Place ID (ChIJ…).
//
// El enlace que devuelve es https://g.page/r/<código>/review, que abre Google Maps
// con la ventana de reseña. El código es base64url (sin '=') de los bytes
// 0x09 + CID (8 bytes little-endian) + 0x10 0x01.
const { send, sameOrigin, readBody, requireAdmin } = require("./_lib");

const API_KEY = process.env.GOOGLE_MAPS_API_KEY || process.env.GOOGLE_PLACES_API_KEY || "";
const MADRID = { latitude: 40.4168, longitude: -3.7038 };
const FIELDS = ["id", "displayName", "formattedAddress", "googleMapsUri", "googleMapsLinks"];
const MAPS_HOSTS = /(^|\.)(google\.[a-z.]+|goo\.gl|g\.page|g\.co)$/i;

function cidToReviewLink(cid) {
  const n = BigInt(cid);
  const bytes = Buffer.alloc(11);
  bytes[0] = 0x09;
  bytes.writeBigUInt64LE(n, 1);
  bytes[9] = 0x10;
  bytes[10] = 0x01;
  return `https://g.page/r/${bytes.toString("base64url")}/review`;
}

// Saca el CID (número decimal en texto) de una URL o texto de Google Maps.
function cidFromText(text) {
  const s = decodeSafe(String(text || ""));
  const cid = s.match(/[?&]cid=(\d{5,20})/);
  if (cid) return cid[1];
  const ftid = s.match(/0x[0-9a-f]{1,16}:0x([0-9a-f]{1,16})/i);
  if (ftid) return BigInt("0x" + ftid[1]).toString();
  return null;
}

// El Place ID (ChIJ…) también se puede montar con los dos números hex de "0x…:0x…"
// de la URL de Maps: base64url de 0x0a 0x12 0x09 + id1 (8 bytes LE) + 0x11 + CID (8 bytes LE).
function placeIdFromFtid(text) {
  const m = decodeSafe(String(text || "")).match(/0x([0-9a-f]{1,16}):0x([0-9a-f]{1,16})/i);
  if (!m) return null;
  const b = Buffer.alloc(20);
  b[0] = 0x0a;
  b[1] = 0x12;
  b[2] = 0x09;
  b.writeBigUInt64LE(BigInt("0x" + m[1]), 3);
  b[11] = 0x11;
  b.writeBigUInt64LE(BigInt("0x" + m[2]), 12);
  return b.toString("base64url");
}

function placeIdFromText(text) {
  const m = decodeSafe(String(text || "")).match(/(?:place_id[:=]|placeid=|^)(ChIJ[A-Za-z0-9_-]{10,})/);
  return m ? m[1] : null;
}

function nameFromMapsUrl(url) {
  try {
    const u = new URL(url);
    const place = u.pathname.match(/\/maps\/place\/([^/]+)/);
    if (place) return decodeSafe(place[1].replace(/\+/g, " "));
    const q = u.searchParams.get("q") || u.searchParams.get("query");
    if (q && !/^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(q)) return q;
  } catch {}
  return null;
}

function decodeSafe(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

// Sigue las redirecciones de un enlace (corto o largo) de Google Maps.
async function expandUrl(url) {
  let current = url;
  for (let i = 0; i < 6; i++) {
    if (cidFromText(current) || placeIdFromText(current)) return current;
    const res = await fetch(current, {
      redirect: "manual",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; ApoloCRM/1.0)", "Accept-Language": "es-ES,es;q=0.9" },
    });
    const next = res.headers.get("location");
    if (!next || res.status < 300 || res.status >= 400) return current;
    current = new URL(next, current).toString();
    // Algunas redirecciones pasan por consent.google.com con la URL real en "continue".
    try {
      const cont = new URL(current).searchParams.get("continue");
      if (cont && /consent\./.test(new URL(current).hostname)) current = cont;
    } catch {}
  }
  return current;
}

function placeToResult(p) {
  const uri = (p.googleMapsLinks && p.googleMapsLinks.placeUri) || p.googleMapsUri || "";
  const cid = cidFromText(uri);
  return {
    name: (p.displayName && p.displayName.text) || "",
    address: p.formattedAddress || "",
    place_id: p.id || "",
    maps_url: uri,
    review_url: cid
      ? cidToReviewLink(cid)
      : (p.googleMapsLinks && p.googleMapsLinks.writeAReviewUri) ||
        (p.id ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(p.id)}` : ""),
  };
}

async function placesFetch(url, init) {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data.error && data.error.message) || `Google respondió ${res.status}`;
    throw new Error(`Google Places: ${msg}`);
  }
  return data;
}

async function searchByName(query) {
  const data = await placesFetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": API_KEY,
      "X-Goog-FieldMask": FIELDS.map((f) => `places.${f}`).join(","),
    },
    body: JSON.stringify({
      textQuery: /madrid/i.test(query) ? query : `${query}, Madrid`,
      languageCode: "es",
      regionCode: "es",
      pageSize: 5,
      locationBias: { circle: { center: MADRID, radius: 40000 } },
    }),
  });
  return (data.places || []).map(placeToResult).filter((r) => r.review_url);
}

async function detailsById(placeId) {
  const data = await placesFetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=es`, {
    headers: { "X-Goog-Api-Key": API_KEY, "X-Goog-FieldMask": FIELDS.join(",") },
  });
  return [placeToResult(data)].filter((r) => r.review_url);
}

const NEED_KEY =
  "Para buscar por nombre falta la clave de Google (GOOGLE_MAPS_API_KEY en Vercel). Mientras tanto, pega el enlace de Google Maps del negocio.";

async function resolve(q) {
  const text = q.trim();
  if (!text) return { error: "Escribe el nombre del negocio o pega su enlace de Google Maps." };

  // 1) Place ID suelto.
  const bareId = /^ChIJ[A-Za-z0-9_-]{10,}$/.test(text) ? text : null;
  if (bareId) {
    if (API_KEY) return { results: await detailsById(bareId) };
    return {
      results: [{ name: "", address: "", place_id: bareId, maps_url: "", review_url: `https://search.google.com/local/writereview?placeid=${bareId}` }],
    };
  }

  // 2) Enlace de Google Maps (largo o corto).
  if (/^https?:\/\//i.test(text) || /^(maps\.app\.goo\.gl|goo\.gl|g\.page|www\.google\.|maps\.google\.)/i.test(text)) {
    let url;
    try {
      url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    } catch {
      return { error: "Ese enlace no es válido." };
    }
    if (!MAPS_HOSTS.test(url.hostname)) return { error: "Pega un enlace de Google Maps (maps.app.goo.gl o google.com/maps)." };
    if (/^\/r\/[^/]+\/review/.test(url.pathname) && url.hostname === "g.page") {
      return { results: [{ name: "", address: "", place_id: "", maps_url: "", review_url: url.toString() }] };
    }
    const full = await expandUrl(url.toString());
    const name = nameFromMapsUrl(full) || "";
    const cid = cidFromText(full);
    if (cid) return { results: [{ name, address: "", place_id: placeIdFromFtid(full) || placeIdFromText(full) || "", maps_url: full, review_url: cidToReviewLink(cid) }] };
    const pid = placeIdFromText(full);
    if (pid && API_KEY) return { results: await detailsById(pid) };
    if (pid) return { results: [{ name, address: "", place_id: pid, maps_url: full, review_url: `https://search.google.com/local/writereview?placeid=${pid}` }] };
    if (name && API_KEY) return { results: await searchByName(name) };
    return { error: "No he podido sacar el negocio de ese enlace. Prueba con el enlace de \"Compartir\" de la ficha del negocio en Google Maps." };
  }

  // 3) Nombre del negocio.
  if (!API_KEY) return { error: NEED_KEY, needsKey: true };
  return { results: await searchByName(text) };
}

module.exports = async (req, res) => {
  try {
    if (req.method !== "POST" && req.method !== "GET") return send(res, 405, { error: "Método no permitido" });
    if (req.method === "POST" && !sameOrigin(req)) return send(res, 403, { error: "Origen no permitido" });
    if (!(await requireAdmin(req, res))) return;
    const body = req.method === "POST" ? await readBody(req) : {};
    const q = String(body.q || req.query.q || "").slice(0, 500);
    const out = await resolve(q);
    if (out.error) return send(res, 400, out);
    if (!out.results.length) return send(res, 404, { error: "No he encontrado ese negocio en Madrid. Revisa el nombre o pega su enlace de Google Maps." });
    return send(res, 200, { results: out.results, hasKey: !!API_KEY });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: e.message || "Error del servidor" });
  }
};

module.exports.cidToReviewLink = cidToReviewLink;
module.exports.cidFromText = cidFromText;
module.exports.placeIdFromText = placeIdFromText;
module.exports.placeIdFromFtid = placeIdFromFtid;
module.exports.nameFromMapsUrl = nameFromMapsUrl;
