"use client";

export const OPENAI_ADS_CONSENT_KEY = "saaleweb_openai_ads_consent_v1";
export const OPENAI_ADS_CONSENT_EVENT = "saaleweb:openai-ads-consent";
export const OPENAI_ADS_PIXEL_ID = process.env.NEXT_PUBLIC_OPENAI_ADS_PIXEL_ID?.trim() ?? "";
export const OPENAI_ADS_ENABLED = process.env.NEXT_PUBLIC_OPENAI_ADS_ENABLED === "true";
type Command = IArguments;
type PixelQueue = ((...args: unknown[]) => void) & { q?: Command[] };
type AdsWindow = Window & { oaiq?: PixelQueue; __saalewebAds?: { consent: boolean; initialized: boolean; leads: WeakSet<object> } };

export function isOpenAiAdsConfigured() {
  return OPENAI_ADS_ENABLED && /^[A-Za-z0-9_-]{8,100}$/.test(OPENAI_ADS_PIXEL_ID);
}

function state() {
  const target = window as AdsWindow;
  target.__saalewebAds ??= { consent: false, initialized: false, leads: new WeakSet() };
  return target.__saalewebAds;
}

export function readOpenAiAdsConsent(): boolean {
  if (typeof window === "undefined") return false;
  try { return window.localStorage.getItem(OPENAI_ADS_CONSENT_KEY) === "granted"; }
  catch { return false; }
}

/** Load nothing until a separate, explicit advertising-measurement opt-in. */
export function updateOpenAiAdsConsent(granted: boolean) {
  if (typeof window === "undefined") return;
  if (!isOpenAiAdsConfigured() || /^\/admin(?:\/|$)/.test(window.location.pathname)) return;
  const target = window as AdsWindow;
  const runtime = state();
  runtime.consent = granted;
  try {
    if (!granted) {
      // Remove unsent conversions if consent is withdrawn before the SDK loads.
      if (target.oaiq?.q) target.oaiq.q = target.oaiq.q.filter((entry) => entry[0] !== "measure");
      target.oaiq?.("consent", false);
      return;
    }
    if (!runtime.initialized) {
      if (!target.oaiq) {
        const queue: PixelQueue = function () {
          // eslint-disable-next-line prefer-rest-params -- Match the documented SDK queue protocol.
          queue.q!.push(arguments);
        };
        queue.q = [];
        target.oaiq = queue;
      }
      target.oaiq("consent", false);
      target.oaiq("init", { pixelId: OPENAI_ADS_PIXEL_ID });
      runtime.initialized = true;
      const script = document.createElement("script");
      script.async = true;
      script.src = "https://bzrcdn.openai.com/sdk/oaiq.min.js";
      script.dataset.saalewebOpenaiAds = "true";
      script.onerror = () => {
        // No retry loop or form failure when an extension/network blocks ads.
        if (target.oaiq?.q) delete target.oaiq;
        runtime.initialized = false;
        script.remove();
      };
      document.head.appendChild(script);
    }
    target.oaiq?.("consent", true);
  } catch {
    runtime.consent = false;
    // Advertising measurement must never prevent sending a real inquiry.
  }
}

/** Called only by the existing confirmed-success lead path, never on a click. */
export function trackOpenAiAdsLead(conversion: object) {
  if (typeof window === "undefined" || !isOpenAiAdsConfigured()) return;
  if (/^\/admin(?:\/|$)/.test(window.location.pathname)) return;
  const runtime = state();
  if (!runtime.consent || runtime.leads.has(conversion)) return;
  const pixel = (window as AdsWindow).oaiq;
  if (!pixel || !runtime.initialized) return;
  try {
    pixel("measure", "lead_created", { type: "customer_action" }, { event_id: crypto.randomUUID(), opt_out: true });
    runtime.leads.add(conversion);
  } catch { /* A blocked pixel must not break successful form handling. */ }
}
