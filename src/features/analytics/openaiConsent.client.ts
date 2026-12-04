"use client";

let sequence: Promise<unknown> = Promise.resolve();

/** Serialize changes so a slow grant cannot arrive after a later withdrawal. */
export function syncOpenAiServerConsent(granted: boolean) {
  sequence = sequence.catch(() => undefined).then(async () => {
    try {
      await fetch("/api/analytics/openai-ads/consent", {
        method: "POST", credentials: "same-origin", cache: "no-store", keepalive: true,
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ granted }),
        signal: AbortSignal.timeout(5_000),
      });
    } catch { /* Missing server consent fails closed; ordinary forms remain usable. */ }
  });
  return sequence;
}
