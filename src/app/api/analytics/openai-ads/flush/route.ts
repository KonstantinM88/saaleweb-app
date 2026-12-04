import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { conversionsHealth, flushLeadConversions, safeSecretEquals } from "@/features/analytics/openaiConversions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(req: Request) {
  const supplied = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1] ?? null;
  if (!safeSecretEquals(supplied, process.env.TELEGRAM_REPORT_SECRET?.trim())) return new NextResponse(null, { status: 401 });
  try {
    // GET is read-only health; cron MUST use POST, with the secret in a header.
    const delivery = req.method === "POST" ? await flushLeadConversions(prisma) : undefined;
    return NextResponse.json({ ok: true, delivery, health: await conversionsHealth(prisma) }, { headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ ok: false, error: "worker_unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
}
export { handle as GET, handle as POST };
