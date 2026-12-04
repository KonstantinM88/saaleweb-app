import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { CONSENT_SECONDS, CONVERSIONS_CONSENT_COOKIE, consentScope, setConversionConsent } from "@/features/analytics/openaiConversions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  // Hostinger may expose an internal HTTP origin to Next behind its HTTPS proxy.
  const sameOrigin = origin === new URL(req.url).origin || origin === "https://saaleweb.de" || origin === "https://www.saaleweb.de";
  if (!sameOrigin || req.headers.get("sec-fetch-site") === "cross-site" ||
    !req.headers.get("content-type")?.startsWith("application/json")) return new NextResponse(null, { status: 403 });
  if (Number(req.headers.get("content-length")) > 128) return new NextResponse(null, { status: 413 });
  const reader = req.body?.getReader();
  let text = "", size = 0;
  if (reader) {
    const decoder = new TextDecoder();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 128) { await reader.cancel(); return new NextResponse(null, { status: 413 }); }
        text += decoder.decode(value, { stream: true });
      }
      text += decoder.decode();
    } finally { reader.releaseLock(); }
  }
  let granted: boolean;
  try {
    const body = JSON.parse(text);
    if (typeof body.granted !== "boolean") return new NextResponse(null, { status: 400 });
    granted = body.granted;
  } catch { return new NextResponse(null, { status: 400 }); }
  try {
    const scope = await setConversionConsent(prisma, consentScope(req.headers), granted);
    const response = NextResponse.json({ ok: !granted || Boolean(scope) }, { status: granted && !scope ? 503 : 200, headers: { "Cache-Control": "no-store" } });
    response.cookies.set(CONVERSIONS_CONSENT_COOKIE, granted && scope ? scope : "", {
      httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: granted && scope ? CONSENT_SECONDS : 0,
    });
    if (!granted) {
      for (const name of ["__oppref", "__obref"]) response.cookies.set(name, "", { path: "/", maxAge: 0 });
    }
    return response;
  } catch { return NextResponse.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
}
