import nextEnv from "@next/env";
import { fileURLToPath } from "node:url";

// For cron/operator use only. Never put the secret in a URL or command argument.
nextEnv.loadEnvConfig(fileURLToPath(new URL("../", import.meta.url)), false, { info() {}, error() { console.error("Environment load failed"); } });
const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && !["--status", "--flush"].includes(args[0]))) {
  console.error("Usage: node scripts/openai-conversions-worker.mjs [--status|--flush]");
  process.exitCode = 1;
} else {
  const secret = process.env.TELEGRAM_REPORT_SECRET?.trim();
  if (!secret) {
    console.error("TELEGRAM_REPORT_SECRET is missing."); process.exitCode = 1;
  } else {
    try {
      const response = await fetch("https://saaleweb.de/api/analytics/openai-ads/flush", {
        method: args[0] === "--flush" ? "POST" : "GET", redirect: "error", cache: "no-store",
        headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(90_000),
      });
      if (!response.ok) {
        console.error(`CAPI worker HTTP ${response.status}`); process.exitCode = 1;
      } else {
        const body = await response.json();
        const health = body.health;
        // Fixed allowlist, never print server/provider bodies or credentials.
        console.log(JSON.stringify({ ok: body.ok === true, enabled: health?.enabled === true, configured: health?.configured === true,
          corrupt: health?.corrupt === true, ...Object.fromEntries(["pending", "sent", "failed", "cancelled", "lastAcceptedAt", "lastFailureStatus"].map((key) => [key, typeof health?.[key] === "number" ? health[key] : null])) }));
        if (body.ok !== true || health?.corrupt === true) process.exitCode = 1;
      }
    } catch { console.error("CAPI worker unavailable; no raw response logged."); process.exitCode = 1; }
  }
}
