"use client";

import { useEffect } from "react";
import { OPENAI_ADS_CONSENT_EVENT, OPENAI_ADS_CONSENT_KEY, readOpenAiAdsConsent, updateOpenAiAdsConsent } from "./openaiAds";
import { syncOpenAiServerConsent } from "./openaiConsent.client";

export function OpenAiAdsTracker() {
  useEffect(() => {
    const apply = (granted: boolean) => {
      updateOpenAiAdsConsent(granted);
      void syncOpenAiServerConsent(granted);
    };
    apply(readOpenAiAdsConsent());
    const change = (event: Event) => {
      const consent = (event as CustomEvent<{ granted?: boolean }>).detail?.granted === true;
      apply(consent);
    };
    const storage = (event: StorageEvent) => {
      if (event.key === OPENAI_ADS_CONSENT_KEY || event.key === null) apply(readOpenAiAdsConsent());
    };
    window.addEventListener(OPENAI_ADS_CONSENT_EVENT, change);
    window.addEventListener("storage", storage);
    return () => {
      window.removeEventListener(OPENAI_ADS_CONSENT_EVENT, change);
      window.removeEventListener("storage", storage);
      // Effect cleanup/navigation is not a withdrawal. Revoking here would
      // erase click references during React Strict Mode or layout remounts.
    };
  }, []);
  return null;
}
