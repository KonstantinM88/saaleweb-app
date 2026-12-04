import "server-only";

import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Prisma, PrismaClient } from "@/generated/prisma/client";

export const CONVERSIONS_OUTBOX_KEY = "openai.conversions.outbox.v1";
export const CONVERSIONS_CONSENT_PREFIX = "openai.conversions.consent.v1.";
export const CONVERSIONS_CONSENT_COOKIE = "sw_ads_consent_v2";
export const CONSENT_SECONDS = 30 * 24 * 60 * 60;
const DAY = 86_400_000;
const MAX_AGE = 6 * DAY; // Leave a margin below the provider's seven-day limit.
const LEASE_MS = 60_000;
const MAX_ATTEMPTS = 12;
const MAX_ENTRIES = 1_000;
export type ConversionsDatabase = Pick<PrismaClient, "settings" | "$transaction">;
type Tx = Prisma.TransactionClient;

const consentSchema = z.object({ granted: z.boolean(), expiresAt: z.number().int() });
const entrySchema = z.object({
  id: z.string(), scope: z.string().uuid(), pixel: z.string(), at: z.number().int(),
  source: z.string(), oppref: z.string().optional(), obref: z.string().optional(),
  state: z.enum(["pending", "processing", "sent", "failed", "cancelled", "expired"]),
  attempts: z.number().int(), nextAt: z.number().int(), lease: z.string().optional(),
  status: z.number().int().optional(),
  deliveredAt: z.number().int().optional(),
});
const ledgerSchema = z.object({ version: z.literal(1), entries: z.array(entrySchema).max(MAX_ENTRIES) });
type Entry = z.infer<typeof entrySchema>;
type Ledger = z.infer<typeof ledgerSchema>;
export type ConsentContext = { scope: string; oppref?: string; obref?: string };

export function conversionsConfiguration() {
  const pixel = process.env.NEXT_PUBLIC_OPENAI_ADS_PIXEL_ID?.trim() ?? "";
  const key = process.env.OPENAI_CONVERSIONS_API_KEY?.trim() ?? "";
  const enabled = process.env.OPENAI_CONVERSIONS_ENABLED === "true";
  const configured = enabled && process.env.NEXT_PUBLIC_OPENAI_ADS_ENABLED === "true" &&
    /^[A-Za-z0-9_-]{8,100}$/.test(pixel) && Boolean(key);
  return { enabled, configured, pixel, key };
}

export function safeSecretEquals(actual: string | null, expected: string | undefined) {
  if (!actual || !expected) return false;
  const left = Buffer.from(actual), right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

function cookieValue(headers: Pick<Headers, "get">, name: string) {
  const raw = headers.get("cookie")?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1);
  if (!raw || raw.length > 2_048) return undefined;
  try { return decodeURIComponent(raw); } catch { return undefined; }
}

export function consentScope(headers: Pick<Headers, "get">) {
  const scope = cookieValue(headers, CONVERSIONS_CONSENT_COOKIE);
  return scope && z.string().uuid().safeParse(scope).success ? scope : undefined;
}

function reference(value: string | undefined) {
  // Preserve the original opaque reference; reject control characters/oversized cookies.
  return value && /^[A-Za-z0-9._~+\/=:-]{1,1024}$/.test(value) ? value : undefined;
}

export function conversionConsentContext(headers: Pick<Headers, "get">): ConsentContext | undefined {
  const scope = consentScope(headers);
  if (!scope) return undefined;
  return { scope, oppref: reference(cookieValue(headers, "__oppref")), obref: reference(cookieValue(headers, "__obref")) };
}

async function lock(tx: Tx) {
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(62411::int, 1204::int)`;
}
async function clock(tx: Tx) {
  const [row] = await tx.$queryRaw<{ now: Date }[]>`SELECT clock_timestamp() AS now`;
  return row.now.getTime();
}
async function ledger(tx: Tx): Promise<Ledger> {
  const row = await tx.settings.findUnique({ where: { key: CONVERSIONS_OUTBOX_KEY }, select: { value: true } });
  return row ? ledgerSchema.parse(row.value) : { version: 1, entries: [] };
}
async function save(tx: Tx, value: Ledger) {
  // JSON serialization strips optional undefined properties for Prisma's Json input.
  const json = JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
  await tx.settings.upsert({ where: { key: CONVERSIONS_OUTBOX_KEY }, create: { key: CONVERSIONS_OUTBOX_KEY, value: json }, update: { value: json } });
}
function scrub(entry: Entry, state: Entry["state"]) {
  entry.state = state;
  delete entry.oppref; delete entry.obref; delete entry.lease;
}
function prune(value: Ledger, now: number) {
  value.entries = value.entries.filter((entry) => entry.at > now - 7 * DAY);
  for (const entry of value.entries) {
    if (["pending", "processing"].includes(entry.state) && entry.at <= now - MAX_AGE) scrub(entry, "expired");
  }
}
async function hasConsent(tx: Tx, scope: string, now: number) {
  const row = await tx.settings.findUnique({ where: { key: CONVERSIONS_CONSENT_PREFIX + scope }, select: { value: true } });
  const parsed = consentSchema.safeParse(row?.value);
  return parsed.success && parsed.data.granted && parsed.data.expiresAt > now;
}

/** Called only by the same-origin consent endpoint, never by submitted form fields. */
export async function setConversionConsent(db: ConversionsDatabase, scope: string | undefined, granted: boolean) {
  if (granted && !conversionsConfiguration().configured) return undefined;
  if (!granted && !scope) return undefined;
  const id = scope || randomUUID();
  return db.$transaction(async (tx) => {
    await lock(tx);
    const now = await clock(tx);
    const value = { granted, expiresAt: now + CONSENT_SECONDS * 1_000 };
    await tx.settings.upsert({ where: { key: CONVERSIONS_CONSENT_PREFIX + id }, create: { key: CONVERSIONS_CONSENT_PREFIX + id, value }, update: { value } });
    if (!granted) {
      const saved = await tx.settings.findUnique({ where: { key: CONVERSIONS_OUTBOX_KEY }, select: { value: true } });
      const parsed = ledgerSchema.safeParse(saved?.value ?? { version: 1, entries: [] });
      // Even corrupt measurement state must not roll back a withdrawal.
      if (parsed.success) {
        const state = parsed.data;
        prune(state, now);
        for (const entry of state.entries) {
          if (entry.scope === id && ["pending", "processing"].includes(entry.state)) scrub(entry, "cancelled");
        }
        await save(tx, state);
      }
    }
    return id;
  });
}

/** Enqueue in the SAME transaction as a genuinely new lead. No HTTP inside it. */
export async function enqueueLeadConversion(tx: Tx, leadId: string, context: ConsentContext | undefined, pagePath?: string) {
  const config = conversionsConfiguration();
  if (!config.configured || !context) return undefined;
  await lock(tx);
  const now = await clock(tx);
  if (!await hasConsent(tx, context.scope, now)) return undefined;
  const saved = await tx.settings.findUnique({ where: { key: CONVERSIONS_OUTBOX_KEY }, select: { value: true } });
  const parsed = ledgerSchema.safeParse(saved?.value ?? { version: 1, entries: [] });
  // Corrupt/full measurement state must not reject a valid customer inquiry.
  if (!parsed.success) { console.warn("[openai-capi] Outbox invalid; measurement skipped."); return undefined; }
  const state = parsed.data;
  prune(state, now);
  const id = `sw_${createHash("sha256").update(leadId).digest("hex")}`;
  if (state.entries.some((entry) => entry.id === id)) return id;
  if (state.entries.length >= MAX_ENTRIES) { console.warn("[openai-capi] Outbox full; measurement skipped."); return undefined; }
  // Do not forward query strings, fragments, external origins or user-entered URLs.
  const path = pagePath && /^\/(?:[A-Za-z0-9_-]+\/?)*$/.test(pagePath) && !/^\/admin(?:\/|$)/.test(pagePath) ? pagePath : "/";
  state.entries.push({ id, scope: context.scope, pixel: config.pixel, at: now, source: `https://saaleweb.de${path}`,
    ...(context.oppref ? { oppref: context.oppref } : {}), ...(context.obref ? { obref: context.obref } : {}),
    state: "pending", attempts: 0, nextAt: now });
  await save(tx, state);
  return id;
}

export function conversionEvent(entry: Pick<Entry, "id" | "at" | "source" | "oppref" | "obref">) {
  return { id: entry.id, type: "lead_created", timestamp_ms: entry.at, action_source: "web", source_url: entry.source,
    ...(entry.oppref ? { oppref: entry.oppref } : {}), ...(entry.obref ? { user: { obref: entry.obref } } : {}),
    opt_out: true, data: { type: "customer_action" } };
}

async function claim(db: ConversionsDatabase, pixel: string): Promise<Entry | undefined> {
  return db.$transaction(async (tx) => {
    await lock(tx);
    const now = await clock(tx), state = await ledger(tx);
    prune(state, now);
    let selected: Entry | undefined;
    for (const entry of state.entries) {
      if (!["pending", "processing"].includes(entry.state) || entry.nextAt > now) continue;
      if (entry.pixel !== pixel || entry.attempts >= MAX_ATTEMPTS) { scrub(entry, "failed"); continue; }
      if (!await hasConsent(tx, entry.scope, now)) { scrub(entry, "cancelled"); continue; }
      entry.state = "processing"; entry.attempts++; entry.nextAt = now + LEASE_MS; entry.lease = randomUUID();
      selected = { ...entry }; break;
    }
    await save(tx, state);
    // Bounded expiry cleanup; updatedAt condition protects concurrent consent refreshes.
    const stale = await tx.settings.findMany({ where: { key: { startsWith: CONVERSIONS_CONSENT_PREFIX }, updatedAt: { lt: new Date(now - CONSENT_SECONDS * 1_000) } }, take: 100, select: { key: true } });
    if (stale.length) await tx.settings.deleteMany({ where: { key: { in: stale.map((row) => row.key) } } });
    return selected;
  });
}

export async function flushLeadConversions(db: ConversionsDatabase, { fetcher = fetch, limit = 10 }: { fetcher?: typeof fetch; limit?: number } = {}) {
  const result = { enabled: false, accepted: 0, retrying: 0, failed: 0 };
  const config = conversionsConfiguration();
  // Retention also runs when delivery is switched off or the credential is missing.
  await db.$transaction(async (tx) => {
    await lock(tx);
    const now = await clock(tx), state = await ledger(tx);
    prune(state, now);
    await save(tx, state);
    await tx.settings.deleteMany({ where: { key: { startsWith: CONVERSIONS_CONSENT_PREFIX }, updatedAt: { lt: new Date(now - CONSENT_SECONDS * 1_000) } } });
  });
  if (!config.configured) return result;
  result.enabled = true;
  for (let count = 0; count < Math.min(Math.max(limit, 0), 20); count++) {
    const entry = await claim(db, config.pixel);
    if (!entry) break;
    // Re-check immediately before transport. Revocation cancels queued/leased work;
    // an HTTP request already in flight cannot be recalled.
    const stillAllowed = await db.$transaction(async (tx) => {
      await lock(tx);
      const state = await ledger(tx);
      return conversionsConfiguration().configured && state.entries.some((item) => item.id === entry.id && item.lease === entry.lease && item.state === "processing") && await hasConsent(tx, entry.scope, await clock(tx));
    });
    if (!stillAllowed) continue;
    let status = 0, retryAfter = 0;
    try {
      const response = await fetcher(`https://bzr.openai.com/v1/events?pid=${encodeURIComponent(config.pixel)}`, {
        method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8_000),
        headers: { Authorization: `Bearer ${config.key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ events: [conversionEvent(entry)] }),
      });
      status = response.status;
      const header = response.headers.get("retry-after");
      if (header) retryAfter = /^\d+$/.test(header) ? Number(header) * 1_000 : Math.max(0, Date.parse(header) - Date.now());
      // Never log provider bodies (they may echo identifiers), and release the stream.
      await response.body?.cancel();
    } catch { /* Ambiguous failures retry with the exact same event ID. */ }
    const accepted = status >= 200 && status < 300;
    const retryable = status === 0 || status === 408 || status === 429 || status >= 500;
    const retry = !accepted && retryable && entry.attempts < MAX_ATTEMPTS;
    await db.$transaction(async (tx) => {
      await lock(tx);
      const now = await clock(tx), state = await ledger(tx);
      const current = state.entries.find((item) => item.id === entry.id && item.lease === entry.lease && item.state === "processing");
      if (!current) return; // A withdrawal or newer lease wins over stale completion.
      current.status = status;
      if (accepted) { current.deliveredAt = now; scrub(current, "sent"); }
      else if (!retry) scrub(current, "failed");
      else {
        current.state = "pending"; delete current.lease;
        current.nextAt = now + Math.min(DAY, Math.max(retryAfter || 0, 60_000 * 2 ** (entry.attempts - 1)));
      }
      await save(tx, state);
    });
    if (accepted) result.accepted++; else if (retry) result.retrying++; else result.failed++;
  }
  return result;
}

export async function conversionsHealth(db: Pick<ConversionsDatabase, "settings">) {
  const { enabled, configured } = conversionsConfiguration();
  const row = await db.settings.findUnique({ where: { key: CONVERSIONS_OUTBOX_KEY }, select: { value: true } });
  const parsed = ledgerSchema.safeParse(row?.value ?? { version: 1, entries: [] });
  if (!parsed.success) return { enabled, configured, corrupt: true, pending: 0, sent: 0, failed: 0, cancelled: 0, lastAcceptedAt: null, lastFailureStatus: null };
  const entries = parsed.data.entries;
  return { enabled, configured, corrupt: false, pending: entries.filter((entry) => ["pending", "processing"].includes(entry.state)).length,
    sent: entries.filter((entry) => entry.state === "sent").length,
    failed: entries.filter((entry) => ["failed", "expired"].includes(entry.state)).length,
    cancelled: entries.filter((entry) => entry.state === "cancelled").length,
    lastAcceptedAt: entries.reduce<number | null>((latest, entry) => entry.deliveredAt ? Math.max(latest ?? 0, entry.deliveredAt) : latest, null),
    lastFailureStatus: entries.filter((entry) => entry.state === "failed").sort((a, b) => b.at - a.at)[0]?.status ?? null };
}
