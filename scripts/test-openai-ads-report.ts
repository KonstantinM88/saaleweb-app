import assert from "node:assert/strict";
import { calendarDate, calendarMidnight, shiftCalendarDate } from "../src/shared/lib/reportCalendar";
import { fetchOpenAiAdsSnapshot } from "../src/features/analytics/openaiAdsReporting";
import { formatOpenAiAdsReport } from "../src/features/notifications/telegramAds";

// Synthetic credentials and fetch only. No DB, Telegram, live ads writes, or real events.
process.env.OPENAI_ADS_API_KEY = "synthetic-advertiser-secret";
process.env.OPENAI_ADS_ACCOUNT_ID = "adacct_test";
process.env.OPENAI_ADS_CAMPAIGN_ID = "cmpn_test";
process.env.TELEGRAM_REPORT_TIMEZONE = "UTC";
const realFetch = globalThis.fetch;
const now = new Date("2026-12-02T03:12:00Z");
const campaign = {
  id: "cmpn_test", name: "Fixture", status: "active",
  budget: { daily_spend_limit_micros: 15000000 },
  start_time: Date.parse("2026-12-03T00:00:00+01:00") / 1000,
  end_time: Date.parse("2026-12-10T00:00:00+01:00") / 1000,
};
type Mode = "normal" | "mismatch" | "empty" | "zero" | "conversion-error" | "missing-expansion" | "invalid-delivery" | "pagination" | "offline";
let mode: Mode = "normal", calls = 0;
let observedRanges: Array<{ start: string; end: string }> = [];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
function install(fixture: Mode, date = now) {
  mode = fixture; calls = 0; observedRanges = [];
  globalThis.fetch = async (input, init) => {
    calls += 1;
    const url = new URL(String(input));
    assert.equal(url.origin, "https://api.ads.openai.com");
    assert.equal(init?.redirect, "error");
    assert.equal(init?.cache, "no-store");
    assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer synthetic-advertiser-secret");
    if (mode === "offline") throw new Error("synthetic-advertiser-secret: never show raw error");
    if (url.pathname === "/v1/ad_account") return json({ id: mode === "mismatch" ? "adacct_other" : "adacct_test", timezone: "Europe/Berlin", currency_code: "EUR" });
    if (url.pathname === "/v1/campaigns/cmpn_test") { assert.equal(init?.method, "GET"); return json(campaign); }
    const today = calendarDate(date, "Europe/Berlin");
    if (url.pathname === "/v1/conversions/insights") {
      assert.equal(init?.method, "POST");
      const body = JSON.parse(String(init.body));
      assert.deepEqual(body.event_names, ["lead_created"]);
      assert.equal(body.attribution_time_basis, "ad_event_time");
      assert.equal(body.attribution_window_days, 30);
      assert.equal(body.view_through_attribution_window_days, 1);
      const range = JSON.parse(body.time_ranges[0]);
      assert.equal(Number(range.end), calendarMidnight(today, "Europe/Berlin").getTime() / 1000);
      observedRanges.push(range);
      if (mode === "conversion-error") return json({ error: "synthetic-advertiser-secret" }, 503);
      return json({ data: mode === "empty" ? [] : Array.from({ length: 14 }, (_, i) => ({
        entity_id: "cmpn_test", date: shiftCalendarDate(today, i - 14),
        ...(mode === "missing-expansion" ? {} : { attributed_events: [
          { event_name: "lead_created", attributed_event_count: mode === "zero" ? 0 : i === 13 ? 2 : 1 },
          { event_name: "other_event", attributed_event_count: 100 },
        ] }),
      })) });
    }
    assert.equal(url.pathname, "/v1/campaigns/cmpn_test/insights");
    assert.equal(init?.method, "GET");
    assert.equal(url.searchParams.get("includes[]"), "zero_impression_items");
    const range = JSON.parse(url.searchParams.get("time_ranges[]")!);
    observedRanges.push(range);
    const daily = url.searchParams.get("time_granularity") === "daily";
    assert(!url.searchParams.getAll("fields[]").some((field) => field.includes("conversions")));
    return json({ has_more: mode === "pagination", data: mode === "empty" ? [] : Array.from({ length: daily ? 14 : 1 }, (_, i) => ({
      campaign_id: "cmpn_test", ...(daily ? { readable_time: shiftCalendarDate(today, i - 14) } : {}),
      impressions: mode === "zero" ? 0 : mode === "invalid-delivery" ? -1 : 100,
      clicks: mode === "zero" ? 0 : 5, spend: mode === "zero" ? 0 : "3.50", cpc: mode === "zero" ? null : "0.7",
    })) });
  };
}
let passed = 0;
async function check(name: string, task: () => void | Promise<void>) { await task(); passed++; console.log(`PASS ${name}`); }
try {
  await check("missing configuration makes no network calls", async () => {
    install("normal"); process.env.OPENAI_ADS_ACCOUNT_ID = "";
    const report = formatOpenAiAdsReport(await fetchOpenAiAdsSnapshot(now));
    assert.match(report, /не подключён/); assert.equal(calls, 0); process.env.OPENAI_ADS_ACCOUNT_ID = "adacct_test";
  });
  await check("account guard stops before campaign reads", async () => {
    install("mismatch"); assert.equal((await fetchOpenAiAdsSnapshot(now)).unavailable, true); assert.equal(calls, 1);
  });
  await check("reported delivery and attributed lead events use separate clocks", async () => {
    install("normal"); const snapshot = await fetchOpenAiAdsSnapshot(now);
    assert.equal(snapshot.days.at(-1)?.leads, 2); assert.equal(snapshot.days.at(-1)?.spend, 3.5);
    assert.equal(snapshot.todayThrough?.toISOString(), "2026-12-02T03:00:00.000Z");
    assert.equal(snapshot.timeZone, "Europe/Berlin"); assert.equal(snapshot.todayDelivery?.clicks, 5);
    const text = formatOpenAiAdsReport(snapshot);
    assert.match(text, /запланирована/); assert.match(text, /3,50/); assert.match(text, /заявки Ads 2/);
    assert.match(text, /Сегодняшние конверсии ещё не оцениваем/); assert(text.length < 4096);
    assert(!text.includes("synthetic-advertiser-secret"));
  });
  await check("empty API rows remain unknown instead of becoming zero", async () => {
    install("empty"); const snapshot = await fetchOpenAiAdsSnapshot(now);
    assert.equal(snapshot.days.at(-1)?.clicks, null); assert.equal(snapshot.days.at(-1)?.leads, null);
    assert.match(formatOpenAiAdsReport(snapshot), /заявки Ads нет данных/);
  });
  await check("explicit zero rows stay distinct from missing data", async () => {
    install("zero"); const snapshot = await fetchOpenAiAdsSnapshot(now);
    assert.equal(snapshot.days.at(-1)?.clicks, 0); assert.equal(snapshot.days.at(-1)?.leads, 0);
    assert.match(formatOpenAiAdsReport(snapshot), /заявки Ads 0/);
  });
  await check("conversion outage preserves traffic and does not fabricate zero leads", async () => {
    install("conversion-error"); const snapshot = await fetchOpenAiAdsSnapshot(now);
    assert.equal(snapshot.days.at(-1)?.clicks, 5); assert.equal(snapshot.days.at(-1)?.leads, null);
    assert.match(formatOpenAiAdsReport(snapshot), /Отчёт конверсий недоступен/);
  });
  await check("missing event expansion is unknown", async () => {
    install("missing-expansion"); assert.equal((await fetchOpenAiAdsSnapshot(now)).days.at(-1)?.leads, null);
  });
  for (const fixture of ["invalid-delivery", "pagination"] as const) await check(`${fixture} is not presented as a complete zero report`, async () => {
    install(fixture); const snapshot = await fetchOpenAiAdsSnapshot(now); assert.equal(snapshot.days.at(-1)?.clicks, null);
  });
  await check("provider exceptions never leak secret or raw errors", async () => {
    install("offline"); const text = formatOpenAiAdsReport(await fetchOpenAiAdsSnapshot(now));
    assert.match(text, /временно недоступен/); assert(!text.includes("synthetic-advertiser-secret"));
  });
  await check("calendar windows respect Berlin DST and never report current-day conversions", async () => {
    const date = new Date("2026-03-30T00:15:00Z"); install("normal", date);
    await fetchOpenAiAdsSnapshot(date);
    const start = calendarMidnight("2026-03-16", "Europe/Berlin").getTime() / 1000;
    const end = calendarMidnight("2026-03-30", "Europe/Berlin").getTime() / 1000;
    assert(observedRanges.some((range) => Number(range.start) === start && Number(range.end) === end));
    assert.equal((end - start) / 3600, 14 * 24 - 1);
  });
  await check("expired campaign is not described as delivering despite active status", async () => {
    const date = new Date("2026-12-10T00:01:00Z"); install("normal", date);
    assert.match(formatOpenAiAdsReport(await fetchOpenAiAdsSnapshot(date)), /период завершён/);
  });
  console.log(`Ads report checks: ${passed} passed; all requests mocked; no Telegram/DB/campaign writes.`);
} finally { globalThis.fetch = realFetch; }
