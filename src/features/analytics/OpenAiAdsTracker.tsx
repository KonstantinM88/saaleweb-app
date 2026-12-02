"use client";

import { useEffect } from "react";
import { OPENAI_ADS_CONSENT_EVENT, OPENAI_ADS_CONSENT_KEY, readOpenAiAdsConsent, updateOpenAiAdsConsent } from "./openaiAds";

export function OpenAiAdsTracker() {
  useEffect(() => {
    updateOpenAiAdsConsent(readOpenAiAdsConsent());
    const change = (event: Event) => {
      const consent = (event as CustomEvent<{ granted?: boolean }>).detail?.granted === true;
      updateOpenAiAdsConsent(consent);
    };
    const storage = (event: StorageEvent) => {
      if (event.key === OPENAI_ADS_CONSENT_KEY || event.key === null) updateOpenAiAdsConsent(readOpenAiAdsConsent());
    };
    window.addEventListener(OPENAI_ADS_CONSENT_EVENT, change);
    window.addEventListener("storage", storage);
    return () => {
      window.removeEventListener(OPENAI_ADS_CONSENT_EVENT, change);
      window.removeEventListener("storage", storage);
      updateOpenAiAdsConsent(false);
    };
  }, []);
  return null;
}
