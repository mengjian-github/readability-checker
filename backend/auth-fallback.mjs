// Site-owned fallback session handlers. They serve /api/auth/* ONLY when the
// platform auth module (lib/shipsite-auth.mjs) returned null, i.e. when the
// unified broker pair is not bound and no direct Google client is configured.
// The same shipsite_sessions table the auth module writes stays authoritative.

const SESSION_COOKIE = "shipsite_session";
const HINT_COOKIE = "shipsite_session_hint";
const encoder = new TextEncoder();

function json(body, status = 200, headers = {}) {
  const out = new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store" });
  for (const [k, v] of Object.entries(headers)) out.set(k, v);
  return new Response(JSON.stringify(body), { status, headers: out });
}

function wantsJson(request) {
  const mode = (request.headers.get("sec-fetch-mode") || "").toLowerCase();
  const accept = request.headers.get("accept") || "";
  return mode === "cors" || mode === "same-origin" || accept.includes("application/json");
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function readCookieValues(request, name) {
  const raw = request.headers.get("cookie") || "";
  const values = [];
  for (const piece of raw.split(";")) {
    const eq = piece.indexOf("=");
    if (eq < 0) continue;
    if (piece.slice(0, eq).trim() !== name) continue;
    let value = piece.slice(eq + 1).trim();
    try { value = decodeURIComponent(value); } catch { /* raw */ }
    values.push(value);
  }
  return values;
}

function sessionCookieHeaders(request, value, maxAge) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  const attrs = `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
  return [
    `${SESSION_COOKIE}=${value}; ${attrs}`,
    `${HINT_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0${secure}`,
  ];
}

async function ensureSessionsTable(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL,
    user_sub TEXT NOT NULL,
    user_email TEXT,
    expires_at TEXT NOT NULL
  )`).run();
}

async function handleMe(request, env) {
  const token = readCookieValues(request, SESSION_COOKIE)[0] || "";
  if (!token || !/^[A-Za-z0-9_-]{16,128}$/.test(token) || !env.DB) return json({ signedIn: false }, 401);
  const tokenHash = await sha256Hex(token);
  await ensureSessionsTable(env.DB);
  const row = await env.DB.prepare(
    "SELECT user_sub, user_email, expires_at FROM shipsite_sessions WHERE token_hash=? LIMIT 1",
  ).bind(tokenHash).first();
  if (!row) return json({ signedIn: false }, 401);
  const rawExp = row.expires_at;
  let expMs = typeof rawExp === "number" ? rawExp : Date.parse(String(rawExp || ""));
  if (typeof rawExp === "number" && expMs < 1e12) expMs *= 1000;
  if (!Number.isFinite(expMs) || expMs <= Date.now()) return json({ signedIn: false }, 401);
  let name = null, picture = null;
  try {
    const identity = await env.DB.prepare(
      "SELECT name, picture FROM shipsite_auth_identities WHERE user_sub=? LIMIT 1",
    ).bind(row.user_sub).first();
    if (identity) { name = identity.name || null; picture = identity.picture || null; }
  } catch { /* identity table optional */ }
  return json({
    signedIn: true,
    user: { email: row.user_email, name, picture },
    plan: "free",
    subscription: false,
  }, 200);
}

async function handleLogout(request, env) {
  const token = readCookieValues(request, SESSION_COOKIE)[0] || "";
  if (token && env.DB) {
    try {
      const tokenHash = await sha256Hex(token);
      await ensureSessionsTable(env.DB);
      await env.DB.prepare("DELETE FROM shipsite_sessions WHERE token_hash=?").bind(tokenHash).run();
    } catch { /* best-effort session cleanup */ }
  }
  const headers = new Headers({ "Cache-Control": "no-store", Pragma: "no-cache" });
  for (const c of sessionCookieHeaders(request, "", 0)) headers.append("Set-Cookie", c);
  if (wantsJson(request) || (request.headers.get("x-requested-with") || "").toLowerCase() === "fetch") {
    headers.set("Content-Type", "application/json");
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
  }
  headers.set("Location", new URL(request.url).origin + "/");
  return new Response(null, { status: 303, headers });
}

function signInUnavailable(request) {
  const origin = new URL(request.url).origin;
  if (wantsJson(request)) return json({ error: "sign_in_unavailable" }, 409);
  return new Response(null, {
    status: 302,
    headers: { Location: origin + "/?sign_in=unavailable", "Cache-Control": "no-store" },
  });
}

/**
 * Returns a Response for /api/auth/* only when the unified broker is unbound,
 * or null to let other handlers answer.
 */
export async function handleAuthFallback(request, env) {
  let pathname = "/";
  try { pathname = new URL(request.url).pathname.replace(/\/+$/, "") || "/"; } catch { return null; }
  if (!pathname.startsWith("/api/auth")) return null;
  if (pathname === "/api/auth/me") {
    try { return await handleMe(request, env); } catch { return json({ signedIn: false }, 401); }
  }
  if (pathname === "/api/auth/logout" && (request.method === "GET" || request.method === "POST")) {
    try { return await handleLogout(request, env); } catch { return json({ ok: false }, 500); }
  }
  if (pathname === "/api/auth/config") {
    return json({ sign_in_ready: false, unified_broker: false, google_ready: false }, 200);
  }
  if ((pathname === "/api/auth/google/start" || pathname === "/api/auth/google/callback") &&
      (request.method === "GET" || request.method === "POST")) {
    return signInUnavailable(request);
  }
  return null;
}
