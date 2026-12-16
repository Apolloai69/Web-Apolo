// Utilidades del CRM de enlaces NFC/QR de Apolo.
// Datos en Upstash Redis (Vercel Storage). Variables que pone Vercel al
// conectar la base de datos: KV_REST_API_URL y KV_REST_API_TOKEN
// (o UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN).
const crypto = require("node:crypto");

const REDIS_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

// Código de alta de un solo uso para crear la primera cuenta. Solo su hash.
const SETUP_CODE_SHA256 = "bf486d373887c5784149a2b1accfa7b0d71725d85afdd2bfe870a28c110598b8";
const FALLBACK_URL = "https://apolomarketingyredes.com";
const SESSION_DAYS = 30;
const COOKIE = "apolo_crm";
const MAX_FAILS = 8;
const CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

async function redis(...command) {
  if (!REDIS_URL || !REDIS_TOKEN) throw new Error("Falta conectar la base de datos (Upstash Redis) en Vercel.");
  const res = await fetch(REDIS_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(command.map(String)),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error);
  return data.result;
}

async function pipeline(commands) {
  if (!commands.length) return [];
  if (!REDIS_URL || !REDIS_TOKEN) throw new Error("Falta conectar la base de datos (Upstash Redis) en Vercel.");
  const res = await fetch(`${REDIS_URL.replace(/\/$/, "")}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${REDIS_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands.map((c) => c.map(String))),
  });
  const data = await res.json();
  return data.map((r) => {
    if (r.error) throw new Error(r.error);
    return r.result;
  });
}

function hashToObject(arr) {
  if (!arr || !arr.length) return null;
  const o = {};
  for (let i = 0; i < arr.length; i += 2) o[arr[i]] = arr[i + 1];
  return o;
}

function send(res, status, data, headers = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(data));
}

function sha256(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 210000, 32, "sha256").toString("hex");
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function readCookie(req, name) {
  const raw = req.headers.cookie || "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

function clientIp(req) {
  return String(req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  return new URL(origin).host === req.headers.host;
}

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return {};
}

// El dueño del panel vive en el hash "admin"; el resto del equipo en "user:<nombre>"
// (lista en el set "users"). Una sesión solo vale mientras su usuario exista.
async function currentAdmin(req) {
  const token = readCookie(req, COOKIE);
  if (!token) return null;
  const username = await redis("GET", `session:${sha256(token)}`);
  if (!username) return null;
  const [owner, isUser] = await pipeline([["HGET", "admin", "username"], ["EXISTS", `user:${username}`]]);
  if (owner === username) return { username, owner: true };
  if (isUser) return { username, owner: false };
  await redis("DEL", `session:${sha256(token)}`);
  return null;
}

// Devuelve { key, hash, salt } de la cuenta con ese nombre (dueño o equipo).
async function findAccount(username) {
  if (!username) return null;
  const [u, hash, salt] = await redis("HMGET", "admin", "username", "hash", "salt");
  if (u && u === username) return { key: "admin", hash, salt };
  const [uh, us] = await redis("HMGET", `user:${username}`, "hash", "salt");
  if (uh && us) return { key: `user:${username}`, hash: uh, salt: us };
  return null;
}

function validUsername(username) {
  return /^[a-z0-9._-]{3,30}$/.test(username);
}

async function requireAdmin(req, res) {
  const admin = await currentAdmin(req);
  if (!admin) send(res, 401, { error: "Sesión caducada. Vuelve a entrar." });
  return admin;
}

async function tooManyAttempts(req) {
  const n = await redis("GET", `fails:${clientIp(req)}`);
  return Number(n || 0) >= MAX_FAILS;
}

async function recordFail(req) {
  const key = `fails:${clientIp(req)}`;
  await pipeline([["INCR", key], ["EXPIRE", key, 900]]);
}

async function startSession(username) {
  const token = crypto.randomBytes(32).toString("hex");
  await redis("SET", `session:${sha256(token)}`, username, "EX", SESSION_DAYS * 86400);
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`;
}

function normalizeCode(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function normalizeUrl(value) {
  const v = String(value || "").trim();
  if (!v) return "";
  const withScheme = /^https?:\/\//i.test(v) ? v : `https://${v}`;
  try {
    const u = new URL(withScheme);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

// Fecha AAAA-MM-DD en hora de Madrid.
function madridDay(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

function randomCode(len = 6) {
  const bytes = crypto.randomBytes(len);
  return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

module.exports = {
  redis,
  pipeline,
  hashToObject,
  send,
  sha256,
  hashPassword,
  safeEqual,
  readCookie,
  sameOrigin,
  readBody,
  currentAdmin,
  findAccount,
  validUsername,
  requireAdmin,
  tooManyAttempts,
  recordFail,
  startSession,
  normalizeCode,
  normalizeUrl,
  randomCode,
  madridDay,
  SETUP_CODE_SHA256,
  FALLBACK_URL,
  COOKIE,
};
