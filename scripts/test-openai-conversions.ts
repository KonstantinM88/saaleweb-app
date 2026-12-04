import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { PrismaPg } from "@prisma/adapter-pg";
import nodemailer from "nodemailer";
import { PrismaClient } from "../src/generated/prisma/client";

// NEVER load .env. This suite is destructive only inside its disposable fixture.
const databaseUrl = process.env.CONVERSIONS_TEST_DATABASE_URL;
assert(databaseUrl, "Set CONVERSIONS_TEST_DATABASE_URL to the disposable test DB.");
const url = new URL(databaseUrl);
assert(["localhost", "127.0.0.1"].includes(url.hostname));
assert.equal(url.port, "55441"); assert.equal(url.pathname, "/capi_integration_test");
process.env.DATABASE_URL = databaseUrl;
process.env.OPENAI_CONVERSIONS_ENABLED = "true";
process.env.NEXT_PUBLIC_OPENAI_ADS_ENABLED = "true";
process.env.NEXT_PUBLIC_OPENAI_ADS_PIXEL_ID = "SYNTHETIC_PIXEL_NOT_REAL";
process.env.OPENAI_CONVERSIONS_API_KEY = "synthetic-key-not-a-credential";
process.env.TELEGRAM_BOT_TOKEN = "";
process.env.TELEGRAM_ADMIN_CHAT_ID = "";
process.env.TELEGRAM_REPORT_SECRET = "synthetic-cron-secret";
process.env.AUTH_SECRET = "synthetic-test-secret";
process.env.MAIL_PROVIDER = "smtp";
process.env.SMTP_HOST = "smtp.example.invalid";
process.env.SMTP_PORT = "465";
process.env.SMTP_SECURE = "true";
process.env.SMTP_USER = "sender@example.test";
process.env.SMTP_PASSWORD = "synthetic-password";
process.env.SMTP_FROM = "SaaleWeb <sender@example.test>";
process.env.LEAD_NOTIFY_TO = "operator@example.test";
process.env.RESEND_API_KEY = "";
process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = "";
process.env.TURNSTILE_SECRET_KEY = "";

const makeDb = () => new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl, max: 4 }) });
const db = makeDb();
const otherDb = makeDb();
Object.assign(globalThis, { prisma: db, AsyncLocalStorage });
const capi = await import("../src/features/analytics/openaiConversions");
type State = { version: 1; entries: Array<{ id: string; scope: string; at: number; source: string; pixel: string; state: string; nextAt: number; attempts: number; lease?: string; oppref?: string; obref?: string; status?: number }> };
const sent: Record<string, unknown>[] = [];
let responseStatus = 202;
let networkFailure = false;
let captchaValid = true;
const mockFetch: typeof fetch = async (input, init) => {
  if (String(input) === "https://challenges.cloudflare.com/turnstile/v0/siteverify") {
    return Response.json({ success: captchaValid, hostname: "saaleweb.de", action: "contact_page" });
  }
  assert.equal(String(input), "https://bzr.openai.com/v1/events?pid=SYNTHETIC_PIXEL_NOT_REAL", "Unexpected outbound request");
  assert.equal(init?.redirect, "error");
  assert.equal(new Headers(init?.headers).get("authorization"), "Bearer synthetic-key-not-a-credential");
  const body = JSON.parse(String(init?.body));
  assert.equal(body.events.length, 1);
  sent.push(body.events[0]);
  if (networkFailure) throw new Error("Synthetic network ambiguity");
  return new Response(null, { status: responseStatus, headers: responseStatus === 429 ? { "Retry-After": "120" } : {} });
};
const realFetch = globalThis.fetch;
globalThis.fetch = mockFetch;

if (process.argv.includes("--worker")) {
  try { console.log(JSON.stringify(await capi.flushLeadConversions(db, { fetcher: mockFetch }))); }
  finally { await db.$disconnect(); await otherDb.$disconnect(); }
  process.exit(0);
}

const realTransport = nodemailer.createTransport;
const mail: unknown[] = [];
nodemailer.createTransport = (() => ({ sendMail: async (message: { to: string }) => {
  assert(message.to.endsWith("@example.test")); mail.push(message); return { messageId: "synthetic" };
} })) as typeof nodemailer.createTransport;
const { workAsyncStorage } = await import("next/dist/server/app-render/work-async-storage.external.js");
const { workUnitAsyncStorage } = await import("next/dist/server/app-render/work-unit-async-storage.external.js");
const { submitContact } = await import("../src/features/contact/actions");
const { createAssistantLead } = await import("../src/features/assistant/lead");
const { emptyAssistantSalesProfile } = await import("../src/features/assistant/profile");
const { POST: consent } = await import("../src/app/api/analytics/openai-ads/consent/route");
const { GET: health, POST: flush } = await import("../src/app/api/analytics/openai-ads/flush/route");
const background: unknown[] = [];
let checks = 0;
async function check(name: string, test: () => Promise<void>) { await test(); checks++; console.log(`PASS ${name}`); }
async function state(): Promise<State> {
  return ((await db.settings.findUnique({ where: { key: capi.CONVERSIONS_OUTBOX_KEY } }))?.value ?? { version: 1, entries: [] }) as unknown as State;
}
async function save(value: State) {
  const json = JSON.parse(JSON.stringify(value));
  await db.settings.upsert({ where: { key: capi.CONVERSIONS_OUTBOX_KEY }, create: { key: capi.CONVERSIONS_OUTBOX_KEY, value: json }, update: { value: json } });
}
async function reset() {
  await db.assistantConversation.deleteMany(); await db.lead.deleteMany(); await db.settings.deleteMany();
  sent.length = 0; mail.length = 0; background.length = 0;
  responseStatus = 202; networkFailure = false; captchaValid = true;
  process.env.OPENAI_CONVERSIONS_ENABLED = "true";
  process.env.OPENAI_CONVERSIONS_API_KEY = "synthetic-key-not-a-credential";
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = ""; process.env.TURNSTILE_SECRET_KEY = "";
}
async function grant() { return (await capi.setConversionConsent(db, undefined, true))!; }
function context(scope: string) { return { scope, oppref: "opaque-click-test", obref: "opaque-browser-test" }; }
function headers(scope?: string) {
  return new Headers({ referer: "https://saaleweb.de/kontakt?private=value", ...(scope ? { cookie: `${capi.CONVERSIONS_CONSENT_COOKIE}=${scope}; __oppref=opaque-click-test; __obref=opaque-browser-test` } : {}) });
}
async function enqueue(scope: string, leadId = randomUUID(), client = db, page = "/kontakt") {
  return client.$transaction((tx) => capi.enqueueLeadConversion(tx, leadId, context(scope), page));
}
function form(source = "contact_page", submissionId = randomUUID()) {
  const data = new FormData();
  Object.entries({ name: "Synthetic Customer", email: "customer@example.test", message: "Synthetic local inquiry only", privacy: "accepted", projectWebsite: "example.test", locale: "de", source, submissionId }).forEach(([key, value]) => data.set(key, value));
  return data;
}
function contact(data: FormData, scope?: string) {
  return workAsyncStorage.run({ route: "/kontakt", afterContext: { after(task: unknown) { background.push(task); } } } as never,
    () => workUnitAsyncStorage.run({ type: "request", phase: "action", headers: headers(scope), usedDynamic: false } as never,
      () => submitContact({ status: "idle" }, data)));
}
function request(path: string, method = "POST", authorization?: string) {
  return new Request(`https://saaleweb.de${path}`, { method, headers: authorization ? { authorization } : undefined });
}
async function worker() {
  return new Promise<{ accepted: number }>((resolve, reject) => {
    const child = spawn(process.execPath, ["--conditions=react-server", "--import", "tsx", "scripts/test-openai-conversions.ts", "--worker"], {
      cwd: process.cwd(), env: process.env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    });
    let output = ""; let errors = "";
    child.stdout.on("data", (value) => { output += value; }); child.stderr.on("data", (value) => { errors += value; });
    child.on("error", reject); child.on("close", (code) => code === 0 ? resolve(JSON.parse(output.trim())) : reject(new Error(`Worker failed: ${errors.slice(0, 150)}`)));
  });
}

try {
  await check("disabled/missing key/absent or forged consent never enqueue or call CAPI; normal contact still saves and mails", async () => {
    await reset(); const scope = await grant();
    for (const value of ["false", "", undefined]) {
      if (value === undefined) delete process.env.OPENAI_CONVERSIONS_ENABLED; else process.env.OPENAI_CONVERSIONS_ENABLED = value;
      assert.equal((await contact(form(), scope)).created, true);
      assert.equal((await capi.flushLeadConversions(db, { fetcher: mockFetch })).enabled, false);
    }
    process.env.OPENAI_CONVERSIONS_ENABLED = "true";
    process.env.OPENAI_CONVERSIONS_API_KEY = "";
    assert.equal(await enqueue(scope), undefined);
    process.env.OPENAI_CONVERSIONS_API_KEY = "synthetic-key-not-a-credential";
    assert.equal((await contact(form())).created, true);
    assert.equal(await enqueue(randomUUID()), undefined);
    assert.equal((await state()).entries.length, 0); assert.equal(sent.length, 0); assert.equal(mail.length, 8);
  });
  await check("new contact/home/audit lead: atomic outbox, one ID and one minimal event; duplicate is silent", async () => {
    await reset(); const scope = await grant();
    for (const source of ["contact_page", "homepage_contact", "website_audit"]) {
      const data = form(source), result = await contact(data, scope);
      assert.equal(result.created, true); assert.match(result.conversion!.openAiEventId!, /^sw_[a-f0-9]{64}$/);
      const before = mail.length;
      assert.equal((await contact(data, scope)).created, false); assert.equal(mail.length, before);
      const delivery = await capi.flushLeadConversions(db, { fetcher: mockFetch }); assert.equal(delivery.accepted, 1);
      assert.equal(sent.at(-1)!.id, result.conversion!.openAiEventId);
    }
    assert.equal(await db.lead.count(), 3); assert.equal(sent.length, 3); assert.equal(background.length, 3);
    assert.equal(mail.length, 6);
    const payload = JSON.stringify(sent);
    for (const excluded of ["customer@example.test", "Synthetic Customer", "Synthetic local", "private", "email", "phone", "ip_address", "user_agent"]) assert(!payload.includes(excluded));
    assert.equal(sent[0].source_url, "https://saaleweb.de/kontakt");
    assert.deepEqual(sent[0].user, { obref: "opaque-browser-test" });
    assert.deepEqual(sent[0].data, { type: "customer_action" }); assert.equal(sent[0].opt_out, true);
    assert((await state()).entries.every((entry) => entry.state === "sent" && !entry.oppref && !entry.obref));
  });
  await check("invalid/captcha-rejected/honeypot contact does not create events", async () => {
    await reset(); const scope = await grant();
    const invalid = form(); invalid.set("email", "invalid"); assert.equal((await contact(invalid, scope)).status, "error");
    const bot = form(); bot.set("website", "bot"); assert.equal((await contact(bot, scope)).created, false);
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = "synthetic"; process.env.TURNSTILE_SECRET_KEY = "synthetic";
    captchaValid = false; const rejected = form(); rejected.set("cf-turnstile-response", "synthetic");
    assert.equal((await contact(rejected, scope)).message, "captcha");
    assert.equal(await db.lead.count(), 0); assert.equal((await state()).entries.length, 0); assert.equal(mail.length, 0);
  });
  await check("parallel duplicate form requests save one lead, one outbox event and one notification pair", async () => {
    await reset(); const scope = await grant(), submissionId = randomUUID();
    const results = await Promise.all([contact(form("contact_page", submissionId), scope), contact(form("contact_page", submissionId), scope)]);
    assert.equal(results.filter((item) => item.created).length, 1);
    assert(results.every((item) => item.status === "success"));
    assert.equal(await db.lead.count(), 1); assert.equal((await state()).entries.length, 1); assert.equal(mail.length, 2);
  });
  await check("assistant handoff sends once; ordinary chat/no consent never enqueue", async () => {
    await reset(); const scope = await grant();
    const conversation = await db.assistantConversation.create({ data: { visitorKey: "synthetic" } });
    const profile = { ...emptyAssistantSalesProfile(), email: "customer@example.test", contactRequested: true };
    const input = { conversationId: conversation.id, profile, locale: "de" as const, pagePath: "/leistungen", adsConsent: context(scope) };
    const result = await createAssistantLead(input); assert.equal(result.created, true);
    assert.equal((await createAssistantLead(input)).created, false);
    assert.equal((await capi.flushLeadConversions(db, { fetcher: mockFetch })).accepted, 1);
    assert.equal(sent[0].id, result.conversion!.openAiEventId);
    const noConsent = await db.assistantConversation.create({ data: { visitorKey: "synthetic-other" } });
    assert.equal((await createAssistantLead({ ...input, conversationId: noConsent.id, adsConsent: undefined })).created, true);
    assert.equal((await state()).entries.length, 1);
    assert.equal((await createAssistantLead({ ...input, profile: emptyAssistantSalesProfile() })).created, false);
  });
  await check("lead transaction rollback removes its pending event", async () => {
    await reset(); const scope = await grant();
    await assert.rejects(db.$transaction(async (tx) => {
      const lead = await tx.lead.create({ data: { name: "Rollback" } });
      await capi.enqueueLeadConversion(tx, lead.id, context(scope), "/"); throw new Error("Rollback");
    }));
    assert.equal(await db.lead.count(), 0); assert.equal((await state()).entries.length, 0);
  });
  await check("cross-process concurrent workers and repeated enqueue never double-claim", async () => {
    await reset(); const scope = await grant(), leadId = randomUUID();
    const ids = await Promise.all([enqueue(scope, leadId), enqueue(scope, leadId, otherDb)]); assert.equal(ids[0], ids[1]);
    for (let count = 0; count < 4; count++) await enqueue(scope);
    const results = await Promise.all([worker(), worker(), capi.flushLeadConversions(otherDb, { fetcher: mockFetch })]);
    assert.equal(results.reduce((sum, item) => sum + item.accepted, 0), 5);
    assert.equal((await state()).entries.filter((entry) => entry.state === "sent").length, 5);
  });
  await check("network/429 retry preserves event ID/timestamp; backoff and permanent failures", async () => {
    await reset(); const scope = await grant(); await enqueue(scope);
    networkFailure = true; assert.equal((await capi.flushLeadConversions(db, { fetcher: mockFetch })).retrying, 1);
    const original = sent[0]; assert.equal((await capi.flushLeadConversions(otherDb, { fetcher: mockFetch })).retrying, 0);
    let saved = await state(); saved.entries[0].nextAt = 0; await save(saved);
    networkFailure = false; responseStatus = 429;
    assert.equal((await capi.flushLeadConversions(otherDb, { fetcher: mockFetch })).retrying, 1);
    assert.deepEqual(sent[1], original);
    saved = await state(); assert(saved.entries[0].nextAt > Date.now() + 110_000); saved.entries[0].nextAt = 0; await save(saved);
    responseStatus = 202; assert.equal((await capi.flushLeadConversions(db, { fetcher: mockFetch })).accepted, 1); assert.deepEqual(sent[2], original);
    await enqueue(scope); responseStatus = 400; assert.equal((await capi.flushLeadConversions(db, { fetcher: mockFetch })).failed, 1);
    assert.equal((await state()).entries.at(-1)!.oppref, undefined);
  });
  await check("expired lease recovers after restart; max attempts and six-day expiry stop sends", async () => {
    await reset(); const scope = await grant(); await enqueue(scope);
    let saved = await state(); Object.assign(saved.entries[0], { state: "processing", lease: "dead-process", attempts: 1, nextAt: 0 }); await save(saved);
    assert.equal((await worker()).accepted, 1);
    await enqueue(scope); saved = await state(); saved.entries.at(-1)!.attempts = 12; await save(saved);
    assert.equal((await capi.flushLeadConversions(db, { fetcher: mockFetch })).accepted, 0);
    await enqueue(scope); saved = await state(); saved.entries.at(-1)!.at = Date.now() - 6 * 86_400_000 - 1_000; await save(saved);
    await capi.flushLeadConversions(db, { fetcher: mockFetch }); assert.equal(sent.length, 0);
    assert.equal((await state()).entries.at(-1)!.state, "expired");
  });
  await check("withdrawal cancels pending and leased events, strips references and blocks an old request", async () => {
    await reset(); const scope = await grant(); await enqueue(scope); await enqueue(scope);
    const saved = await state(); Object.assign(saved.entries[1], { state: "processing", lease: "old-worker", nextAt: Date.now() + 60_000 }); await save(saved);
    await capi.setConversionConsent(db, scope, false);
    assert.equal(await enqueue(scope), undefined);
    await capi.flushLeadConversions(otherDb, { fetcher: mockFetch }); assert.equal(sent.length, 0);
    assert((await state()).entries.every((entry) => entry.state === "cancelled" && !entry.oppref && !entry.obref));
    await capi.setConversionConsent(db, scope, true);
    assert.equal((await capi.flushLeadConversions(db, { fetcher: mockFetch })).accepted, 0, "Regrant must not revive old events");
  });
  await check("expired consent fails closed; optional references and untrusted URLs stay minimal", async () => {
    await reset(); const scope = await grant();
    await db.settings.update({ where: { key: capi.CONVERSIONS_CONSENT_PREFIX + scope }, data: { value: { granted: true, expiresAt: 0 } } });
    assert.equal(await enqueue(scope), undefined);
    await capi.setConversionConsent(db, scope, true);
    const parsed = capi.conversionConsentContext(new Headers({ cookie: `${capi.CONVERSIONS_CONSENT_COOKIE}=${scope}; __oppref=%0Asecret; __obref=${"x".repeat(2050)}` }));
    assert.deepEqual(parsed, { scope, oppref: undefined, obref: undefined });
    await db.$transaction((tx) => capi.enqueueLeadConversion(tx, "minimal", parsed, "https://evil.example/?email=private"));
    await capi.flushLeadConversions(db, { fetcher: mockFetch });
    assert.equal(sent[0].source_url, "https://saaleweb.de/"); assert.equal(sent[0].user, undefined); assert.equal(sent[0].oppref, undefined);
  });
  await check("same-origin consent endpoint; cron authorization, read-only GET and configured POST", async () => {
    await reset();
    const make = (origin: string, body = '{"granted":true}', cookie = "") => new Request("https://saaleweb.de/api/analytics/openai-ads/consent", { method: "POST", headers: { origin, "content-type": "application/json", cookie }, body });
    assert.equal((await consent(make("https://evil.example"))).status, 403);
    assert.equal((await consent(make("https://saaleweb.de", "{}"))).status, 400);
    assert.equal((await consent(make("https://saaleweb.de", JSON.stringify({ granted: true, padding: "x".repeat(200) })))).status, 413);
    process.env.OPENAI_CONVERSIONS_ENABLED = "false";
    assert.equal((await consent(make("https://saaleweb.de"))).status, 503);
    process.env.OPENAI_CONVERSIONS_ENABLED = "true";
    const proxied = new Request("http://internal-next:3000/api/analytics/openai-ads/consent", { method: "POST", headers: { origin: "https://saaleweb.de", "content-type": "application/json" }, body: '{"granted":true}' });
    assert.equal((await consent(proxied)).status, 200);
    const crossSite = make("https://saaleweb.de"); crossSite.headers.set("sec-fetch-site", "cross-site");
    assert.equal((await consent(crossSite)).status, 403);
    const granted = await consent(make("https://saaleweb.de")); assert.equal(granted.status, 200);
    const cookie = granted.headers.get("set-cookie")!; assert(cookie.includes("HttpOnly")); assert(cookie.includes("SameSite=lax"));
    const scope = capi.consentScope(new Headers({ cookie })); assert(scope); await enqueue(scope);
    assert.equal((await flush(request("/flush"))).status, 401);
    assert.equal((await flush(request("/flush", "POST", "Bearer wrong"))).status, 401);
    const auth = "Bearer synthetic-cron-secret";
    assert.equal((await health(request("/flush", "GET", auth))).status, 200); assert.equal(sent.length, 0);
    assert.equal((await flush(request("/flush", "POST", auth))).status, 200); assert.equal(sent.length, 1);
    assert.equal((await consent(make("https://saaleweb.de", '{"granted":false}', cookie))).status, 200);
    assert.equal(await enqueue(scope), undefined);
  });
  await check("corrupt ledger fails closed for delivery but does not break contacts or withdrawal", async () => {
    await reset(); const scope = await grant();
    await db.settings.create({ data: { key: capi.CONVERSIONS_OUTBOX_KEY, value: { invalid: true } } });
    assert.equal((await contact(form(), scope)).created, true);
    await assert.rejects(capi.flushLeadConversions(db, { fetcher: mockFetch }));
    await capi.setConversionConsent(db, scope, false); assert.equal(sent.length, 0);
    assert.equal((await capi.conversionsHealth(db)).corrupt, true);
  });
  await check("disabled delivery still prunes seven-day receipts and old consent records", async () => {
    await reset(); const scope = await grant(); await enqueue(scope);
    const saved = await state(); saved.entries[0].at = Date.now() - 8 * 86_400_000; await save(saved);
    await db.$executeRaw`UPDATE "Settings" SET "updatedAt" = CURRENT_TIMESTAMP - INTERVAL '31 days' WHERE key = ${capi.CONVERSIONS_CONSENT_PREFIX + scope}`;
    process.env.OPENAI_CONVERSIONS_ENABLED = "false";
    await capi.flushLeadConversions(db, { fetcher: mockFetch });
    assert.equal((await state()).entries.length, 0); assert.equal(sent.length, 0);
    assert.equal(await db.settings.count({ where: { key: { startsWith: capi.CONVERSIONS_CONSENT_PREFIX } } }), 0);
  });
  await check("full queue degrades measurement only; Telegram health has no identifiers", async () => {
    await reset(); const scope = await grant(); await enqueue(scope);
    const original = (await state()).entries[0];
    await save({ version: 1, entries: Array.from({ length: 1_000 }, (_, index) => ({ ...original, id: `synthetic-${index}` })) });
    const result = await contact(form(), scope); assert.equal(result.created, true); assert.equal(result.conversion?.openAiEventId, undefined);
    assert.equal((await state()).entries.length, 1_000); assert.equal(mail.length, 2);
    const { formatConversionsHealth } = await import("../src/features/notifications/telegramAds");
    const report = formatConversionsHealth(await capi.conversionsHealth(db));
    assert(report.includes("1000")); assert(!report.includes(scope)); assert(!report.includes("opaque-")); assert(!report.includes("synthetic-key"));
  });
  await check("browser grant/withdrawal synchronization stays ordered and survives transport failure", async () => {
    const { syncOpenAiServerConsent } = await import("../src/features/analytics/openaiConsent.client");
    const choices: boolean[] = [];
    let release!: () => void;
    globalThis.fetch = async (input, init) => {
      assert.equal(String(input), "/api/analytics/openai-ads/consent"); assert.equal(init?.credentials, "same-origin");
      const { granted } = JSON.parse(String(init?.body)); choices.push(granted);
      if (granted) await new Promise<void>((resolve) => { release = resolve; });
      return Response.json({ ok: true });
    };
    const granted = syncOpenAiServerConsent(true), withdrawn = syncOpenAiServerConsent(false);
    await new Promise((resolve) => setImmediate(resolve)); assert.deepEqual(choices, [true]);
    release(); await Promise.all([granted, withdrawn]); assert.deepEqual(choices, [true, false]);
    globalThis.fetch = async () => { throw new Error("Synthetic failed consent request"); };
    await assert.doesNotReject(syncOpenAiServerConsent(false));
    globalThis.fetch = mockFetch;
  });
  console.log(`${checks} integration scenarios passed. Disposable PostgreSQL, mocked CAPI/SMTP; no real messages or events.`);
} finally {
  globalThis.fetch = realFetch; nodemailer.createTransport = realTransport;
  await db.$disconnect(); await otherDb.$disconnect();
}
