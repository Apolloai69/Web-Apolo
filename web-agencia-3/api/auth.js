const {
  redis,
  send,
  sha256,
  hashPassword,
  safeEqual,
  readCookie,
  sameOrigin,
  readBody,
  currentAdmin,
  tooManyAttempts,
  recordFail,
  startSession,
  SETUP_CODE_SHA256,
  COOKIE,
} = require("./_lib");
const crypto = require("node:crypto");

module.exports = async (req, res) => {
  try {
    if (req.method === "GET") {
      const admin = await currentAdmin(req);
      const exists = await redis("EXISTS", "admin");
      return send(res, 200, { admin, needsSetup: !exists });
    }
    if (req.method !== "POST") return send(res, 405, { error: "Método no permitido" });
    if (!sameOrigin(req)) return send(res, 403, { error: "Origen no permitido" });
    const body = await readBody(req);
    const username = String(body.username || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (body.action === "setup") {
      if (await tooManyAttempts(req)) return send(res, 429, { error: "Demasiados intentos. Espera 15 minutos." });
      if (await redis("EXISTS", "admin")) return send(res, 409, { error: "Ya existe una cuenta. Inicia sesión." });
      if (!safeEqual(sha256(String(body.code || "").trim().toUpperCase()), SETUP_CODE_SHA256)) {
        await recordFail(req);
        return send(res, 401, { error: "Código de alta incorrecto." });
      }
      if (username.length < 3) return send(res, 400, { error: "El usuario necesita al menos 3 caracteres." });
      if (password.length < 8) return send(res, 400, { error: "La contraseña necesita al menos 8 caracteres." });
      const salt = crypto.randomBytes(16).toString("hex");
      const created = await redis("HSETNX", "admin", "username", username);
      if (!created) return send(res, 409, { error: "Ya existe una cuenta. Inicia sesión." });
      await redis("HSET", "admin", "hash", hashPassword(password, salt), "salt", salt);
      return send(res, 200, { ok: true }, { "Set-Cookie": await startSession(username) });
    }

    if (body.action === "login") {
      if (await tooManyAttempts(req)) return send(res, 429, { error: "Demasiados intentos. Espera 15 minutos." });
      const [u, hash, salt] = await redis("HMGET", "admin", "username", "hash", "salt");
      const ok = u && u === username && safeEqual(hashPassword(password, salt), hash);
      if (!ok) {
        await recordFail(req);
        return send(res, 401, { error: "Usuario o contraseña incorrectos." });
      }
      return send(res, 200, { ok: true }, { "Set-Cookie": await startSession(username) });
    }

    if (body.action === "logout") {
      const token = readCookie(req, COOKIE);
      if (token) await redis("DEL", `session:${sha256(token)}`);
      return send(res, 200, { ok: true }, { "Set-Cookie": `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });
    }

    if (body.action === "password") {
      if (!(await currentAdmin(req))) return send(res, 401, { error: "Sesión caducada. Vuelve a entrar." });
      const [hash, salt] = await redis("HMGET", "admin", "hash", "salt");
      if (!safeEqual(hashPassword(String(body.current || ""), salt), hash)) {
        return send(res, 401, { error: "La contraseña actual no es correcta." });
      }
      const next = String(body.next || "");
      if (next.length < 8) return send(res, 400, { error: "La contraseña nueva necesita al menos 8 caracteres." });
      const newSalt = crypto.randomBytes(16).toString("hex");
      await redis("HSET", "admin", "hash", hashPassword(next, newSalt), "salt", newSalt);
      return send(res, 200, { ok: true });
    }

    return send(res, 400, { error: "Acción desconocida" });
  } catch (e) {
    console.error(e);
    return send(res, 500, { error: e.message || "Error del servidor" });
  }
};
