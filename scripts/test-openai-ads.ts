import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_OPENAI_ADS_ENABLED = process.argv.includes("--disabled") ? "false" : "true";
process.env.NEXT_PUBLIC_OPENAI_ADS_PIXEL_ID = "TEST_PIXEL_NOT_REAL";
const ads = await import("../src/features/analytics/openaiAds");
const savedWindow = globalThis.window;
const savedDocument = globalThis.document;
type TestScript = { src?: string; async?: boolean; dataset: Record<string, string>; onerror?: () => void; remove(): void };
const commands = () => ((window as unknown as { oaiq?: { q?: IArguments[] } }).oaiq?.q ?? []).map((entry) => Array.from(entry));
const measurements = () => commands().filter((row) => row[0] === "measure");
let scripts: TestScript[] = [];
let count = 0;
function setup(consent: string | null = null, path = "/", blockedStorage = false) {
  scripts = [];
  globalThis.window = {
    location: { pathname: path },
    localStorage: { getItem(key: string) { if (blockedStorage) throw new Error("blocked"); return key === ads.OPENAI_ADS_CONSENT_KEY ? consent : "granted"; } },
  } as unknown as Window & typeof globalThis;
  globalThis.document = {
    createElement() { return { dataset: {}, remove() {} }; },
    head: { appendChild(script: TestScript) { scripts.push(script); } },
  } as unknown as Document;
}
function check(name: string, test: () => void) { test(); count++; console.log(`PASS ${name}`); }

try {
  setup();
  if (process.argv.includes("--disabled")) {
    ads.updateOpenAiAdsConsent(true);
    ads.trackOpenAiAdsLead({ email: "test@example.invalid" });
    assert.equal(scripts.length, 0);
    assert.equal(commands().length, 0);
    console.log("PASS deployment switch OFF: no SDK or events, even with attempted opt-in");
  } else {
    check("default/denied/invalid consent loads nothing", () => {
      for (const value of [null, "denied", "true", "corrupt"]) {
        setup(value); ads.updateOpenAiAdsConsent(ads.readOpenAiAdsConsent()); ads.trackOpenAiAdsLead({});
        assert.equal(scripts.length, 0); assert.equal(measurements().length, 0);
      }
    });
    check("Google Analytics consent is not an advertising opt-in", () => {
      setup(); ads.updateOpenAiAdsConsent(ads.readOpenAiAdsConsent()); assert.equal(scripts.length, 0);
    });
    check("explicit grant: one SDK, denied before init, then grant", () => {
      setup("granted"); ads.updateOpenAiAdsConsent(ads.readOpenAiAdsConsent()); ads.updateOpenAiAdsConsent(true);
      assert.equal(scripts.length, 1);
      assert.equal(scripts[0].src, "https://bzrcdn.openai.com/sdk/oaiq.min.js");
      assert.deepEqual(commands().slice(0, 3), [["consent", false], ["init", { pixelId: "TEST_PIXEL_NOT_REAL" }], ["consent", true]]);
      assert.equal(measurements().length, 0, "grant/page load is not a lead");
    });
    check("one successful conversion object produces one minimal lead event", () => {
      const conversion = { email: "person@example.invalid", phone: "+490000000", pagePath: "/?secret=test", leadCampaign: "private" };
      ads.trackOpenAiAdsLead(conversion); ads.trackOpenAiAdsLead(conversion);
      assert.equal(measurements().length, 1);
      const event = measurements()[0];
      assert.equal(event[1], "lead_created"); assert.deepEqual(event[2], { type: "customer_action" });
      assert.equal((event[3] as {opt_out:boolean}).opt_out, true);
      assert.match((event[3] as {event_id:string}).event_id, /^[0-9a-f-]{36}$/);
      assert.ok(!JSON.stringify(event).includes("person@")); assert.ok(!JSON.stringify(event).includes("private"));
    });
    check("separate successful leads remain distinct", () => { ads.trackOpenAiAdsLead({}); assert.equal(measurements().length, 2); });
    check("server and Pixel share the same deduplication ID", () => {
      const openAiEventId = `sw_${"a".repeat(64)}`;
      ads.trackOpenAiAdsLead({ openAiEventId });
      assert.equal((measurements().at(-1)![3] as { event_id: string }).event_id, openAiEventId);
    });
    check("withdrawal clears pending events before SDK load and blocks new leads", () => {
      ads.updateOpenAiAdsConsent(false); ads.trackOpenAiAdsLead({});
      assert.equal(measurements().length, 0); assert.deepEqual(commands().at(-1), ["consent", false]);
    });
    check("regrant does not replay a lead from before consent", () => {
      const before = {}; ads.trackOpenAiAdsLead(before); ads.updateOpenAiAdsConsent(true);
      assert.equal(measurements().length, 0); assert.equal(scripts.length, 1);
    });
    check("loaded SDK gets immediate withdrawal command", () => {
      const calls: unknown[][] = [];
      (window as unknown as {oaiq: (...args:unknown[])=>void}).oaiq = (...args) => { calls.push(args); };
      ads.updateOpenAiAdsConsent(false); ads.trackOpenAiAdsLead({});
      assert.deepEqual(calls, [["consent", false]]);
    });
    check("blocked storage fails closed", () => { setup(null, "/", true); ads.updateOpenAiAdsConsent(ads.readOpenAiAdsConsent()); assert.equal(scripts.length, 0); });
    check("admin path never loads SDK or sends events", () => { setup("granted", "/admin/leads"); ads.updateOpenAiAdsConsent(true); ads.trackOpenAiAdsLead({}); assert.equal(scripts.length, 0); });
    check("SDK failure has no retry loop or thrown form error", () => {
      setup(); ads.updateOpenAiAdsConsent(true); scripts[0].onerror!();
      assert.doesNotThrow(() => ads.trackOpenAiAdsLead({})); assert.equal(measurements().length, 0);
      assert.equal(scripts.length, 1);
    });
    console.log(`${count} isolated tests passed; SDK transport substituted, no external traffic, leads or mail.`);
  }
} finally {
  if (savedWindow === undefined) Reflect.deleteProperty(globalThis, "window"); else globalThis.window = savedWindow;
  if (savedDocument === undefined) Reflect.deleteProperty(globalThis, "document"); else globalThis.document = savedDocument;
}
