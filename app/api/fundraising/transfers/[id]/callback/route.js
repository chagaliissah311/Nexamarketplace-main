import { verifyTransferCallbackToken } from "@/lib/fundraisingTransfers";
import { invalidateFundraisingCampaign } from "@/lib/fundraisingRevalidation";
import { checkRateLimit } from "@/lib/redisRateLimiter";
import { extractClientIp } from "@/lib/mpesaSecurity";
import { fundraisingJson, fundraisingError, settleFundraisingTransfer } from "@/modules/fundraising";
export async function POST(request, { params }) {
  try {
    const { id } = await params;
    const url = new URL(request.url);
    const kind = ["timeout", "status"].includes(url.searchParams.get("kind")) ? url.searchParams.get("kind") : "result";
    if (!verifyTransferCallbackToken(id, url.searchParams.get("token"), kind)) return fundraisingJson({ error: "Unauthorized" }, 401);
    const limit = await checkRateLimit(`fundraising-transfer-callback:${extractClientIp(request)}:${id}`, 30, 60_000, { failClosed: true });
    if (!limit.allowed) return fundraisingJson({ error: "Callback service unavailable or rate-limited" }, limit.status || 429);
    // A queue timeout is not proof that money did not move. Retain the hold.
    if (kind === "timeout") return fundraisingJson({ accepted: true, status: "processing" });
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).byteLength > 64 * 1024) return fundraisingJson({ error: "Callback body is too large" }, 413);
    let body;
    try { body = JSON.parse(rawBody); } catch { return fundraisingJson({ error: "Invalid callback payload" }, 400); }
    const result = await settleFundraisingTransfer(id, body, kind);
    if (result.campaignId) await invalidateFundraisingCampaign(result.campaignId);
    return fundraisingJson(result);
  } catch (error) { return fundraisingError(error); }
}
