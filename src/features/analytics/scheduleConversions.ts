import "server-only";
import { after } from "next/server";
import { prisma } from "@/lib/prisma";
import { flushLeadConversions } from "./openaiConversions";

/** Durable outbox survives an interrupted after(); protected cron resumes it. */
export function scheduleLeadConversions() {
  try {
    after(async () => {
      try { await flushLeadConversions(prisma, { limit: 3 }); }
      catch { console.warn("[openai-capi] Worker unavailable; durable retry remains queued."); }
    });
  } catch { console.warn("[openai-capi] Background scheduling unavailable; durable retry remains queued."); }
}
