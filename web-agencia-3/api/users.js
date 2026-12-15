// Equipo del CRM: el dueño del panel da de alta, lista y borra usuarios.
// Cada usuario entra con su propio nombre y contraseña y ve las mismas tarjetas.
const { redis, pipeline, send, hashPassword, sameOrigin, readBody, requireAdmin, findAccount, validUsername } = require("./_lib");
const crypto = require("node:crypto");

const MAX_USERS = 20;

module.exports = async (req, res) => {
  try {
    const me = await requireAdmin(req, res);
    if (!me) return;
    if (!me.owner) return send(res, 403, { error: "Solo el dueño del panel puede gestionar el equipo." });
    if (req.method !== "GET" && !sameOrigin(req)) return send(res, 403, { error: "Origen no permitido" });

    if (req.method === "GET") {
      const names = ((await redis("SMEMBERS", "users")) || []).sort();
      const created = names.length ? await pipeline(names.map((n) => ["HGET", `user:${n}`, "created"])) : [];
      return send(res, 200, { users: names.map((username, i) => ({ username, created: created[i] || null })) });
    }

    if (req.method === "POST") {
      const body = await readBody(req);
      const username = String(body.username || "").trim().toLowerCase();
      const password = String(body.password || "");
      if (!validUsername(username)) {
        return send(res, 400, { error: "El usuario debe tener de 3 a 30 caracteres: letras sin tilde, números, punto, guion o guion bajo." });
      }
      if (password.length < 8) return send(res, 400, { error: "La contraseña necesita al menos 8 caracteres." });
      if (await findAccount(username)) return send(res, 409, { error: "Ese usuario ya existe." });
      if ((await redis("SCARD", "users")) >= MAX_USERS) return send(res, 400, { error: `Máximo ${MAX_USERS} usuarios.` });
      const salt = crypto.randomBytes(16).toString("hex");
      const created = await redis("HSETNX", `user:${username}`, "salt", salt);
      if (!created) return send(res, 409, { error: "Ese usuario ya existe." });
      await pipeline([
        ["HSET", `user:${username}`, "hash", hashPassword(password, salt), "created", new Date().toISOString(), "created_by", me.username],
        ["SADD", "users", username],
      ]);
      return send(res, 200, { ok: true, username });
    }

    if (req.method === "DELETE") {
      const username = String((req.query && req.query.username) || "").trim().toLowerCase();
      if (!username || username === me.username) return send(res, 400, { error: "No puedes borrar esa cuenta." });
      const removed = await redis("SREM", "users", username);
      await redis("DEL", `user:${username}`);
      if (!removed) return send(res, 404, { error: "Ese usuario no existe." });
      return send(res, 200, { ok: true });
    }

    return send(res, 405, { error: "Método no permitido" });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: e.message || "Error del servidor" });
  }
};
