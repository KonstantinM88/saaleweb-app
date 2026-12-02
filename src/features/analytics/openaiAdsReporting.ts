import "server-only";

import { z } from "zod";
import { calendarDate, calendarMidnight, shiftCalendarDate } from "@/shared/lib/reportCalendar";

const amount = z.union([z.number(), z.string().regex(/^\d+(?:\.\d+)?$/)])
  .transform(Number).refine((value) => Number.isFinite(value) && value >= 0);
const optionalAmount = amount.nullish();
const accountSchema = z.object({ id: z.string(), timezone: z.string(), currency_code: z.string().regex(/^[A-Z]{3}$/) });
const campaignSchema = z.object({
  id: z.string(), name: z.string(), status: z.string(),
  start_time: optionalAmount, end_time: optionalAmount,
  budget: z.object({ daily_spend_limit_micros: optionalAmount, lifetime_spend_limit_micros: optionalAmount }),
});
const deliveryRow = z.object({
  campaign_id: z.string(), readable_time: z.string().optional(),
  impressions: optionalAmount, clicks: optionalAmount, spend: optionalAmount, cpc: optionalAmount,
});
const deliverySchema = z.object({ data: z.array(deliveryRow), has_more: z.boolean().optional() });
const conversionSchema = z.object({
  data: z.array(z.object({
    entity_id: z.string(), date: z.string(),
    attributed_events: z.array(z.object({ event_name: z.string(), attributed_event_count: amount })).optional(),
  })),
});

export type AdsDelivery = { impressions: number | null; clicks: number | null; spend: number | null; cpc: number | null };
export type AdsDay = AdsDelivery & { date: string; leads: number | null };
export type OpenAiAdsSnapshot = {
  configured: boolean;
  asOf: Date;
  unavailable?: boolean;
  campaign?: z.infer<typeof campaignSchema>;
  currency: string;
  timeZone: string;
  today: string;
  todayThrough: Date | null;
  todayDelivery: AdsDelivery | null;
  days: AdsDay[];
  conversionsAvailable: boolean;
};

const noDelivery = (): AdsDelivery => ({ impressions: null, clicks: null, spend: null, cpc: null });

/** Aggregate reports only. This module cannot change campaigns or submit conversion events. */
export async function fetchOpenAiAdsSnapshot(now = new Date()): Promise<OpenAiAdsSnapshot> {
  const key = process.env.OPENAI_ADS_API_KEY?.trim();
  const accountId = process.env.OPENAI_ADS_ACCOUNT_ID?.trim();
  const campaignId = process.env.OPENAI_ADS_CAMPAIGN_ID?.trim();
  const empty: OpenAiAdsSnapshot = {
    configured: Boolean(key && accountId && campaignId), asOf: now, currency: "EUR", timeZone: "Europe/Berlin",
    today: calendarDate(now, "Europe/Berlin"), todayThrough: null, todayDelivery: null,
    days: [], conversionsAvailable: false,
  };
  if (!empty.configured) return empty;

  try {
    if (!/^adacct_[a-zA-Z0-9]+$/.test(accountId!) || !/^cmpn_[a-zA-Z0-9]+$/.test(campaignId!)) {
      throw new Error("Invalid reporting identifiers");
    }
    const request = async (path: string, body?: Record<string, unknown>): Promise<unknown> => {
      // Only the read-only conversion report uses POST. Never forward credentials to redirects.
      if (body && path !== "/conversions/insights") throw new Error("Unsupported reporting request");
      const response = await fetch(`https://api.ads.openai.com/v1${path}`, {
        method: body ? "POST" : "GET",
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
        redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8_000),
      });
      // Do not surface raw provider errors: they can contain sensitive request details.
      if (!response.ok) throw new Error(`Ads reporting HTTP ${response.status}`);
      return response.json();
    };
    const account = accountSchema.parse(await request("/ad_account"));
    if (account.id !== accountId) throw new Error("Ads account mismatch");
    new Intl.DateTimeFormat("en", { timeZone: account.timezone }).format(now);
    const today = calendarDate(now, account.timezone);
    Object.assign(empty, { currency: account.currency_code, timeZone: account.timezone, today });
    const campaign = campaignSchema.parse(await request(`/campaigns/${campaignId}`));
    if (campaign.id !== campaignId) throw new Error("Ads campaign mismatch");
    const first = shiftCalendarDate(today, -14);
    const yesterday = shiftCalendarDate(today, -1);
    const start = calendarMidnight(first, account.timezone).getTime() / 1000;
    const midnight = calendarMidnight(today, account.timezone).getTime() / 1000;
    const through = Math.floor(now.getTime() / 3_600_000) * 3600;
    const delivery = async (from: number, to: number, daily: boolean) => {
      const params = new URLSearchParams({ aggregation_level: "campaign", time_granularity: daily ? "daily" : "none", limit: "100" });
      params.append("time_ranges[]", JSON.stringify({ type: "unix_range", start: String(from), end: String(to) }));
      params.append("includes[]", "zero_impression_items");
      for (const field of ["campaign.id", "campaign.impressions", "campaign.clicks", "campaign.spend", "campaign.cpc", ...(daily ? ["metadata.readable_time"] : [])]) {
        params.append("fields[]", field);
      }
      const result = deliverySchema.parse(await request(`/campaigns/${campaignId}/insights?${params}`));
      if (result.has_more || result.data.some((row) => row.campaign_id !== campaignId)) throw new Error("Incomplete or mismatched Ads report");
      return result.data;
    };
    const results = await Promise.allSettled([
      delivery(start, midnight, true),
      request("/conversions/insights", {
        aggregation_level: "campaign", entity_ids: [campaignId], time_granularity: "daily",
        time_ranges: [JSON.stringify({ type: "unix_range", start: String(start), end: String(midnight) })],
        attribution_time_basis: "ad_event_time", attribution_window_days: 30, view_through_attribution_window_days: 1,
        include: ["attributed_events"], event_names: ["lead_created"], include_zero_rows: true,
      }).then((value) => {
        const result = conversionSchema.parse(value);
        if (result.data.some((row) => row.entity_id !== campaignId || row.date < first || row.date > yesterday)) throw new Error("Mismatched conversion report");
        return result.data;
      }),
      through > midnight ? delivery(midnight, through, false) : Promise.resolve([]),
    ]);
    const daily = results[0].status === "fulfilled" ? results[0].value : [];
    const conversionRows = results[1].status === "fulfilled" ? results[1].value : null;
    const todayRows = results[2].status === "fulfilled" ? results[2].value : [];
    const days = Array.from({ length: 14 }, (_, index): AdsDay => {
      const date = shiftCalendarDate(first, index);
      const rows = daily.filter((row) => row.readable_time === date);
      const conversions = conversionRows?.filter((row) => row.date === date);
      const row = rows.length === 1 ? rows[0] : null;
      const events = conversions?.length === 1 ? conversions[0].attributed_events : undefined;
      return {
        date, impressions: row?.impressions ?? null, clicks: row?.clicks ?? null,
        spend: row?.spend ?? null, cpc: row?.cpc ?? null,
        // A missing daily row is unknown. A returned expansion with no matching events is an explicit zero.
        leads: events ? events.filter((event) => event.event_name === "lead_created").reduce((sum, event) => sum + event.attributed_event_count, 0) : null,
      };
    });
    const current = todayRows.length === 1 ? todayRows[0] : null;
    return {
      configured: true, asOf: now, campaign, currency: account.currency_code, timeZone: account.timezone, today,
      todayThrough: through > midnight ? new Date(through * 1000) : null,
      todayDelivery: current ? { impressions: current.impressions ?? null, clicks: current.clicks ?? null, spend: current.spend ?? null, cpc: current.cpc ?? null } : noDelivery(),
      days, conversionsAvailable: conversionRows !== null,
    };
  } catch {
    return { ...empty, unavailable: true };
  }
}
