"use client";

import { useEffect, useState } from "react";
import {
  ANALYTICS_CONSENT_STORAGE_KEY,
  updateAnalyticsConsent,
  type AnalyticsConsent,
} from "./gtm";
import { ATTRIBUTION_CONSENT_EVENT } from "./attribution";
import { OPENAI_ADS_CONSENT_EVENT, OPENAI_ADS_CONSENT_KEY, readOpenAiAdsConsent } from "./openaiAds";

export type AnalyticsConsentLabels = {
  title: string;
  text: string;
  accept: string;
  reject: string;
  settings: string;
  privacy: string;
  adsTitle?: string;
  adsText?: string;
  adsDetails?: string;
  save?: string;
  analyticsLabel?: string;
};

export function AnalyticsConsentBanner({
  labels,
  privacyHref,
  adsConfigured = false,
}: {
  labels: AnalyticsConsentLabels;
  privacyHref: string;
  adsConfigured?: boolean;
}) {
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [analyticsSelected, setAnalyticsSelected] = useState(false);
  const [adsSelected, setAdsSelected] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        setOpen(window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY) === null || (adsConfigured && window.localStorage.getItem(OPENAI_ADS_CONSENT_KEY) === null));
        setAnalyticsSelected(window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY) === "granted");
        setAdsSelected(readOpenAiAdsConsent());
      } catch {
        setOpen(true);
      }
      setReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [adsConfigured]);

  const choose = (value: AnalyticsConsent, advertising = false) => {
    try {
      window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, value);
    } catch {
      // Consent still applies for the current page even if storage is blocked.
    }
    updateAnalyticsConsent(value);
    if (adsConfigured) {
      try { window.localStorage.setItem(OPENAI_ADS_CONSENT_KEY, advertising ? "granted" : "denied"); } catch { /* Current-page consent still applies. */ }
      window.dispatchEvent(new CustomEvent(OPENAI_ADS_CONSENT_EVENT, { detail: { granted: advertising } }));
      setAdsSelected(advertising);
    }
    setAnalyticsSelected(value === "granted");
    // Attribution listens to the same consent decision; no parallel consent
    // state is introduced. A denial also removes its versioned local record.
    window.dispatchEvent(new CustomEvent(ATTRIBUTION_CONSENT_EVENT, { detail: { consent: value } }));
    setOpen(false);
  };

  if (!ready) return null;

  if (!open) {
    return (
      <button
        type="button"
        data-analytics-consent-settings
        onClick={() => setOpen(true)}
        className="fixed bottom-3 left-3 z-75 rounded-full border border-line bg-white/90 px-3 py-2 text-[11px] font-bold text-slate-600 shadow-lg backdrop-blur-sm transition hover:border-brand-purple/40 hover:text-brand-purple focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-purple"
      >
        {labels.settings}
      </button>
    );
  }

  return (
    <aside
      data-analytics-consent-banner
      aria-live="polite"
      aria-label={labels.title}
      className="fixed inset-x-3 bottom-3 z-100 mx-auto max-h-[calc(100dvh-1.5rem)] max-w-2xl overflow-y-auto rounded-[22px] border border-white/70 bg-slate-950/96 p-4 text-white shadow-[0_28px_90px_-34px_rgba(15,23,42,0.92)] backdrop-blur-xl sm:bottom-5 sm:max-h-[calc(100dvh-2.5rem)] sm:p-6"
    >
      <p className="text-[15px] font-extrabold sm:text-base">{labels.title}</p>
      <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-300 sm:mt-2 sm:text-[13px]">{labels.text}</p>
      {adsConfigured && <div className="mt-4 space-y-3 rounded-xl border border-white/15 p-3">
        <label className="flex items-start gap-3 text-sm text-white">
          <input type="checkbox" checked={analyticsSelected} onChange={(event) => setAnalyticsSelected(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-violet-500" />
          <span>{labels.analyticsLabel}</span>
        </label>
        <div>
          <label className="flex items-start gap-3 text-sm text-white">
            <input type="checkbox" checked={adsSelected} onChange={(event) => setAdsSelected(event.target.checked)} className="mt-0.5 size-5 shrink-0 accent-violet-500" />
            <span className="font-bold">{labels.adsTitle}</span>
          </label>
          <details className="group ml-8 mt-1">
            <summary className="flex min-h-9 w-fit cursor-pointer list-none items-center gap-2 rounded-md text-xs font-semibold text-slate-300 underline decoration-white/30 underline-offset-4 transition hover:text-white focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 [&::-webkit-details-marker]:hidden">
              {labels.adsDetails}
              <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" className="size-3.5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none">
                <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </summary>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">{labels.adsText}</p>
          </details>
        </div>
      </div>}
      <div className="mt-3 flex flex-wrap items-center gap-2 sm:mt-4 sm:gap-2.5">
        <button
          type="button"
          onClick={() => choose(adsConfigured ? (analyticsSelected ? "granted" : "denied") : "granted", adsConfigured && adsSelected)}
          className="btn-shine min-h-10 rounded-xl bg-brand px-4 py-2 text-sm font-extrabold text-white sm:min-h-11 sm:py-2.5"
        >
          {adsConfigured ? labels.save : labels.accept}
        </button>
        <button
          type="button"
          onClick={() => choose("denied")}
          className="min-h-10 rounded-xl border border-white/20 bg-white/5 px-4 py-2 text-sm font-bold text-white transition hover:bg-white/10 sm:min-h-11 sm:py-2.5"
        >
          {labels.reject}
        </button>
        <a
          href={privacyHref}
          className="px-2 py-2 text-xs font-semibold text-slate-300 underline decoration-white/30 underline-offset-4 hover:text-white"
        >
          {labels.privacy}
        </a>
      </div>
    </aside>
  );
}
