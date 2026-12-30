// Site-owned shared Stripe fulfillment. fulfillStripeEvent(event, env) receives
// an ALREADY VERIFIED Stripe event: no Stripe-Signature and no
// OWNER_RELAY_SECRET check happens here. Both entry points call it:
// - POST /api/pay/webhook: this worker verifies STRIPE_WEBHOOK_SECRET first;
// - POST /api/pay/relay:  lib/shipsite-relay.mjs verifies the relay signature
//   first and hands the event over through options.fulfill.
// Dedupe is by Stripe event id (shipsite_pay_events) and, for refunds, by
// refund id, so a replay through either entry point stays a no-op. Every
// effect requires the checkout's shipsite_project_id metadata to match
// env.SHIPSITE_PROJECT_ID; orders stay pending until a paid session lands.

const PROJECT_ID_RE = /^prj_[A-Za-z0-9-]{1,64}$/;
const CHECKOUT_PAID_TYPES = new Set([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
]);
const encoder = new TextEncoder();

function json(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function ensureTables(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_pay_orders (
      order_id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      provider TEXT NOT NULL DEFAULT 'stripe',
      provider_session_id TEXT,
      provider_subscription_id TEXT,
      tier_id TEXT,
      period TEXT,
      amount_cents INTEGER,
      amount_usd REAL,
      currency TEXT,
      livemode INTEGER NOT NULL DEFAULT 0,
      buyer_email TEXT,
      user_sub TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_entitlements (
      user_ref TEXT NOT NULL,
      tier_id TEXT NOT NULL,
      order_id TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      source TEXT NOT NULL DEFAULT 'stripe',
      granted_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (user_ref, tier_id)
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_pay_events (
      event_id TEXT PRIMARY KEY,
      event_type TEXT,
      order_id TEXT,
      processed_at_ms INTEGER NOT NULL
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS shipsite_pay_refunds (
      refund_id TEXT PRIMARY KEY,
      order_id TEXT,
      amount_cents INTEGER,
      currency TEXT,
      processed_at_ms INTEGER NOT NULL
    )`),
  ]);
}

async function recordEvent(db, name, props) {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const id = "evs_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  await db.prepare(
    "INSERT INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(id, name, "/api/pay/webhook", JSON.stringify(props), new Date().toISOString(), "stripe-webhook").run();
}

// A checkout carries shipsite_project_id, order_id and shipsite_tier_id
// metadata (set by checkout creation with subscription_data and
// payment_intent_data mirrors). Any checkout without this project's tag, or
// without its order binding, is never granted.
function checkoutPayload(event, projectId) {
  if (!CHECKOUT_PAID_TYPES.has(event?.type)) return null;
  const session = event.data?.object;
  if (!session || typeof session !== "object") return null;
  if (session.payment_status !== "paid") return null; // unpaid stays pending
  const meta = session.metadata ?? {};
  if (String(meta.shipsite_project_id ?? "") !== projectId) return null;
  const orderId = String(meta.order_id ?? "").trim();
  const tierId = String(meta.shipsite_tier_id ?? "").trim();
  if (!orderId || !tierId) return null;
  return {
    orderId,
    tierId,
    period: String(meta.shipsite_period ?? meta.period ?? "").trim() || null,
    sessionId: session.id ?? null,
    subscriptionId: session.subscription ?? null,
    amountCents: typeof session.amount_total === "number" ? session.amount_total : null,
    currency: typeof session.currency === "string" ? session.currency : null,
    amountUsd: typeof meta.amount_usd === "number" ? meta.amount_usd
      : typeof session.amount_total === "number" && session.currency === "usd" ? session.amount_total / 100 : null,
    livemode: event.livemode === true,
    buyerEmail: session.customer_details?.email ?? session.customer_email ?? null,
    userSub: String(meta.shipsite_user_sub ?? "").trim() || null,
  };
}

async function grantCheckout(db, event, projectId, pay) {
  const now = new Date().toISOString();
  const userRef = pay.userSub || pay.buyerEmail || pay.orderId;
  const statements = [
    db.prepare(
      `INSERT INTO shipsite_pay_orders (order_id, project_id, provider, provider_session_id, provider_subscription_id,
         tier_id, period, amount_cents, amount_usd, currency, livemode, buyer_email, user_sub, status, created_at, updated_at)
       VALUES (?, ?, 'stripe', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', ?, ?)
       ON CONFLICT(order_id) DO UPDATE SET
         provider_session_id=excluded.provider_session_id,
         provider_subscription_id=excluded.provider_subscription_id,
         status='paid', amount_cents=excluded.amount_cents, amount_usd=excluded.amount_usd,
         currency=excluded.currency, buyer_email=excluded.buyer_email, user_sub=excluded.user_sub,
         updated_at=excluded.updated_at`,
    ).bind(pay.orderId, projectId, pay.sessionId, pay.subscriptionId, pay.tierId, pay.period,
      pay.amountCents, pay.amountUsd, pay.currency, pay.livemode ? 1 : 0, pay.buyerEmail, pay.userSub, now, now),
    db.prepare(
      `INSERT INTO shipsite_entitlements (user_ref, tier_id, order_id, status, source, granted_at, updated_at)
       VALUES (?, ?, ?, 'active', 'stripe', ?, ?)
       ON CONFLICT(user_ref, tier_id) DO UPDATE SET
         order_id=excluded.order_id, status='active', updated_at=excluded.updated_at`,
    ).bind(userRef, pay.tierId, pay.orderId, now, now),
  ];
  await db.batch(statements);
  const orderIdDigest = (await sha256Hex(pay.orderId)).slice(0, 16);
  await recordEvent(db, "purchase", {
    provider: "stripe", order_id: orderIdDigest, tier: pay.tierId,
    amount_usd: pay.amountUsd, currency: pay.currency, livemode: pay.livemode,
  });
  await recordEvent(db, "checkout_completed", {
    provider: "stripe", order_id: orderIdDigest, tier: pay.tierId, livemode: pay.livemode,
  });
}

function refundPayload(event, projectId) {
  if (event?.type !== "charge.refunded") return null;
  const charge = event.data?.object;
  const meta = charge?.metadata ?? {};
  if (meta.shipsite_project_id != null && String(meta.shipsite_project_id) !== projectId) return null;
  const refund = charge?.refunds?.data?.find((r) => r.status === "succeeded") ?? null;
  const refundId = String(refund?.id ?? event.data?.object?.id ?? "").trim();
  if (!refundId) return null;
  const orderId = String(meta.order_id ?? "").trim();
  return {
    refundId,
    orderId,
    amountCents: typeof refund?.amount === "number" ? refund.amount : charge?.amount_refunded ?? null,
    currency: refund?.currency ?? charge?.currency ?? null,
    livemode: event.livemode === true,
  };
}

async function applyRefund(db, projectId, refund) {
  const seen = await db.prepare("SELECT refund_id FROM shipsite_pay_refunds WHERE refund_id=?").bind(refund.refundId).first();
  if (seen) return; // refund already applied; nothing else to do
  const now = new Date().toISOString();
  if (refund.orderId) {
    const order = await db.prepare("SELECT order_id, user_sub, buyer_email, tier_id FROM shipsite_pay_orders WHERE order_id=?")
      .bind(refund.orderId).first();
    if (order) {
      await db.batch([
        db.prepare("UPDATE shipsite_pay_orders SET status='refunded', updated_at=? WHERE order_id=?").bind(now, refund.orderId),
        ...(order.tier_id ? [db.prepare(
          "UPDATE shipsite_entitlements SET status='revoked', updated_at=? WHERE order_id=?"
        ).bind(now, refund.orderId)] : []),
      ]);
    }
  }
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO shipsite_pay_refunds (refund_id, order_id, amount_cents, currency, processed_at_ms) VALUES (?,?,?,?,?)")
      .bind(refund.refundId, refund.orderId || null, refund.amountCents, refund.currency, Date.now()),
  ]);
  const orderIdDigest = refund.orderId ? (await sha256Hex(refund.orderId)).slice(0, 16) : null;
  await recordEvent(db, "refund", {
    provider: "stripe", order_id: orderIdDigest, refund_id: refund.refundId,
    amount_usd: refund.currency === "usd" && typeof refund.amountCents === "number" ? refund.amountCents / 100 : null,
    currency: refund.currency, livemode: refund.livemode,
  });
}

function subscriptionPayload(event, projectId) {
  if (event?.type !== "customer.subscription.updated" && event?.type !== "customer.subscription.deleted") return null;
  const sub = event.data?.object;
  const meta = sub?.metadata ?? {};
  if (String(meta.shipsite_project_id ?? "") !== projectId) return null;
  return {
    subscriptionId: sub.id ?? null,
    tierId: String(meta.shipsite_tier_id ?? "").trim(),
    status: event.type === "customer.subscription.deleted" || ["canceled", "unpaid", "incomplete_expired"].includes(sub?.status)
      ? "revoked" : "active",
    userSub: String(meta.shipsite_user_sub ?? "").trim() || null,
  };
}

async function applySubscription(db, projectId, sub) {
  const now = new Date().toISOString();
  if (!sub.tierId) return;
  const userRef = sub.userSub;
  if (!userRef) {
    const order = await db.prepare(
      "SELECT user_sub, buyer_email FROM shipsite_pay_orders WHERE provider_subscription_id=? ORDER BY updated_at DESC LIMIT 1"
    ).bind(sub.subscriptionId).first();
    if (!order) return;
    sub.userSub = order.user_sub || order.buyer_email;
  }
  await db.prepare(
    `UPDATE shipsite_entitlements SET status=?, updated_at=? WHERE user_ref=? AND tier_id=?`
  ).bind(sub.status, now, sub.userSub, sub.tierId).run();
}

/**
 * Fulfill an ALREADY VERIFIED Stripe event. Returns { received: true } only
 * after the DB writes commit; throws on storage failure (the caller turns
 * that into a retryable error); returns false for an event this site must not
 * act on. Safe to call twice for the same event from either entry point.
 */
export async function fulfillStripeEvent(event, env) {
  const projectId = String(env.SHIPSITE_PROJECT_ID ?? "");
  if (!PROJECT_ID_RE.test(projectId)) throw new Error("project_unconfigured");
  if (!env.DB) throw new Error("db_missing");
  if (!event || typeof event.id !== "string") return false;
  await ensureTables(env.DB);
  const seen = await env.DB.prepare("SELECT event_id FROM shipsite_pay_events WHERE event_id=?").bind(event.id).first();
  if (seen) return { received: true, duplicate: true };
  const mark = env.DB.prepare(
    "INSERT OR IGNORE INTO shipsite_pay_events (event_id, event_type, order_id, processed_at_ms) VALUES (?, ?, ?, ?)"
  );

  const pay = checkoutPayload(event, projectId);
  if (pay) {
    await grantCheckout(env.DB, event, projectId, pay);
    await mark.bind(event.id, event.type, pay.orderId, Date.now()).run();
    return { received: true };
  }
  const refund = refundPayload(event, projectId);
  if (refund) {
    await applyRefund(env.DB, projectId, refund);
    await mark.bind(event.id, event.type, refund.orderId || null, Date.now()).run();
    return { received: true };
  }
  const sub = subscriptionPayload(event, projectId);
  if (sub) {
    await applySubscription(env.DB, projectId, sub);
    await mark.bind(event.id, event.type, null, Date.now()).run();
    return { received: true };
  }
  // Unrelated or untagged notification: acknowledge without side effects and
  // remember the event id so a replay through the other entry point is a no-op.
  await mark.bind(event.id, String(event.type ?? "").slice(0, 120), null, Date.now()).run();
  return { received: true, ignored: true };
}

// POST /api/pay/webhook — the site's own Stripe endpoint. Verifies the
// Stripe-Signature HMAC against STRIPE_WEBHOOK_SECRET, then hands the event
// to the shared fulfillStripeEvent.
export async function handleStripeWebhook(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
  const secret = typeof env.STRIPE_WEBHOOK_SECRET === "string" ? env.STRIPE_WEBHOOK_SECRET : "";
  if (!secret) return json({ error: "webhook_secret_not_configured" }, 503);
  const raw = await request.text();
  const header = request.headers.get("stripe-signature") ?? "";
  const parts = Object.fromEntries(header.split(",").map((kv) => {
    const eq = kv.indexOf("=");
    return eq < 0 ? [kv.trim(), ""] : [kv.slice(0, eq).trim(), kv.slice(eq + 1)];
  }));
  if (parts.t && parts.v1) {
    const expected = await hmacHex(secret, `${parts.t}.${raw}`);
    if (!timingSafeEqual(expected, parts.v1)) return json({ error: "invalid_signature" }, 400);
    const age = Math.abs(Date.now() / 1000 - Number(parts.t));
    if (!Number.isFinite(age) || age > 60 * 10) return json({ error: "signature_expired" }, 400);
  } else {
    return json({ error: "invalid_signature" }, 400);
  }
  let event;
  try { event = JSON.parse(raw); } catch { return json({ error: "invalid_json" }, 400); }
  try {
    const outcome = await fulfillStripeEvent(event, env);
    if (!outcome) return json({ error: "event_not_accepted" }, 400);
    return json(outcome);
  } catch (err) {
    console.warn(`stripe-fulfillment-failed: ${err?.message ?? err}`);
    return json({ error: "fulfillment_failed" }, 500);
  }
}

async function hmacHex(secret, payload) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqual(a, b) {
  const left = encoder.encode(String(a));
  const right = encoder.encode(String(b));
  const len = Math.max(left.length, right.length);
  let diff = left.length === right.length ? 0 : 1;
  for (let i = 0; i < len; i++) diff |= (left[i % left.length] ?? 0) ^ (right[i % right.length] ?? 0);
  return diff === 0;
}

// GET /api/pay/plan — no auth required. This site's sales are closed
// (paused-sales gate, lib/site-config.json): the paywall answers its state
// and sells nothing; checkout stays unavailable.
export async function handlePayPlan(request, env) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405, { Allow: "GET" });
  return json({ ok: true, salesOpen: false, tiers: [], projectId: env.SHIPSITE_PROJECT_ID ?? null });
}

// GET /api/pay/status — the mode comes from the key checkout would charge
// with; with no live Stripe key bound the site keeps paid actions disabled.
export async function handlePayStatus(request, env) {
  if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405, { Allow: "GET" });
  const live = /^sk_live_|^rk_live_/.test(String(env.STRIPE_SECRET_KEY ?? ""));
  const test = /^sk_test_/.test(String(env.STRIPE_SECRET_KEY ?? ""));
  return json({
    keysBound: live || test,
    ready: live,
    mode: live ? "live" : test ? "test" : "setup",
    project: env.SHIPSITE_PROJECT_ID ?? null,
    products: [],
  }, 200);
}
