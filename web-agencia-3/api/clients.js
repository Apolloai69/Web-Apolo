// CRUD de clientes y tarjetas. Cada tarjeta se identifica por su código.
const {
  redis,
  pipeline,
  hashToObject,
  send,
  sameOrigin,
  readBody,
  requireAdmin,
  normalizeCode,
  normalizeUrl,
  randomCode,
} = require("./_lib");

function clean(input, partial) {
  const out = {};
  if (input.name !== undefined || !partial) {
    const name = String(input.name || "").trim();
    if (!name) return { error: "Pon el nombre del cliente." };
    out.name = name.slice(0, 120);
  }
  for (const key of ["destination", "nfc_destination"]) {
    if (input[key] !== undefined) {
      const url = normalizeUrl(input[key]);
      if (url === null) return { error: "Hay un enlace que no es válido. Revisa que empiece por https://" };
      out[key] = url;
    }
  }
  if (input.notes !== undefined) out.notes = String(input.notes).slice(0, 2000);
  if (input.active !== undefined) out.active = input.active ? "1" : "0";
  return { data: out };
}

function flat(obj) {
  return Object.entries(obj).flat();
}

async function list() {
  const codes = (await redis("SMEMBERS", "codes")) || [];
  const rows = await pipeline(codes.map((c) => ["HGETALL", `client:${c}`]));
  return rows
    .map((r, i) => {
      const o = hashToObject(r);
      if (!o) return null;
      const qr = Number(o.scans_qr || 0);
      const nfc = Number(o.scans_nfc || 0);
      const link = Number(o.scans_link || 0);
      return {
        slug: codes[i],
        name: o.name || "",
        destination: o.destination || "",
        nfc_destination: o.nfc_destination || "",
        notes: o.notes || "",
        active: o.active === "0" ? 0 : 1,
        created_at: o.created_at || "",
        updated_at: o.updated_at || "",
        scans_qr: qr,
        scans_nfc: nfc,
        scans_total: qr + nfc + link,
        last_scan: o.last_scan || null,
      };
    })
    .filter(Boolean)
    .sort((a, b) => (b.updated_at || "").localeCompare(a.updated_at || ""));
}

module.exports = async (req, res) => {
  try {
    if (req.method !== "GET" && !sameOrigin(req)) return send(res, 403, { error: "Origen no permitido" });
    if (!(await requireAdmin(req, res))) return;
    const now = new Date().toISOString();

    if (req.method === "GET") return send(res, 200, { clients: await list() });

    const body = await readBody(req);

    if (req.method === "POST" && req.query.batch) {
      const count = Math.max(1, Math.min(200, Math.floor(Number(body.count) || 10)));
      const codes = [];
      let guard = 0;
      while (codes.length < count && guard < count * 5) {
        guard++;
        const code = randomCode();
        const added = await redis("SADD", "codes", code);
        if (!added) continue;
        await redis("HSET", `client:${code}`, "name", "", "destination", "", "created_at", now, "updated_at", now);
        codes.push(code);
      }
      return send(res, 201, { codes });
    }

    if (req.method === "POST") {
      const v = clean(body, false);
      if (v.error) return send(res, 400, { error: v.error });
      const code = normalizeCode(body.slug || body.name);
      if (code.length < 2) return send(res, 400, { error: "El enlace es demasiado corto." });
      const added = await redis("SADD", "codes", code);
      if (!added) return send(res, 409, { error: `Ya hay un cliente con el enlace "${code}". Elige otro.` });
      await redis("HSET", `client:${code}`, ...flat({ active: "1", ...v.data, created_at: now, updated_at: now }));
      return send(res, 201, { slug: code });
    }

    const code = normalizeCode(req.query.code);
    if (!code || !(await redis("SISMEMBER", "codes", code))) return send(res, 404, { error: "No existe esa tarjeta." });

    if (req.method === "PUT") {
      const v = clean(body, true);
      if (v.error) return send(res, 400, { error: v.error });
      await redis("HSET", `client:${code}`, ...flat({ ...v.data, updated_at: now }));
      return send(res, 200, { ok: true });
    }

    if (req.method === "DELETE") {
      await pipeline([["SREM", "codes", code], ["DEL", `client:${code}`]]);
      return send(res, 200, { ok: true });
    }

    return send(res, 405, { error: "Método no permitido" });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: e.message || "Error del servidor" });
  }
};
