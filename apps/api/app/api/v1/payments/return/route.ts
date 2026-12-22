import { getServerPool } from "@/lib/server-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function escapeHtml(value: string): string {
  const entities: Record<string, string> = {
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
  };
  return value.replace(/[&<>"']/g, (char) => entities[char] ?? char);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const reference = url.searchParams.get("reference") ?? "";
  const provider = url.searchParams.get("provider") ?? "";
  if (!/^PAY-[A-Z0-9-]{8,80}$/.test(reference) || !["notchpay", "saspay"].includes(provider)) {
    return new Response("Invalid payment reference.", { status: 400 });
  }
  try {
    const result = await getServerPool().query(
      "select status from public.payments where reference=$1 and provider=$2 limit 1",
      [reference, provider]
    );
    if (result.rowCount !== 1) return new Response("Payment reference not found.", { status: 404 });
    const status = String(result.rows[0].status);
    const pending = status === "pending";
    const heading = status === "successful" ? "Payment received"
      : status === "failed" ? "Payment not completed"
      : status === "review" ? "Payment under review"
      : status === "refunded" ? "Payment refunded"
      : "Payment confirmation pending";
    const message = status === "successful"
      ? "Nettio has received a confirmed payment. You may return to the app."
      : status === "failed"
        ? "The provider did not complete this payment. Return to Nettio and retry or choose another method."
        : status === "review"
          ? "The transaction needs a manual reconciliation check. Do not pay again until Nettio support has reviewed it."
          : status === "refunded"
            ? "This payment has been refunded."
            : "The provider is processing your payment. Nettio will update your booking only after a verified provider notification.";
    const safeHeading = escapeHtml(heading);
    const safeMessage = escapeHtml(message);
    const safeReference = escapeHtml(reference);
    const html = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
      (pending ? "<meta http-equiv=\"refresh\" content=\"6\">" : "") +
      "<title>Nettio payment</title><style>body{margin:0;background:#f7f9f7;color:#14221b;font:16px system-ui,sans-serif;display:grid;min-height:100vh;place-items:center}.panel{width:min(92vw,480px);padding:32px;background:#fff;border:1px solid #e4ebe6;border-radius:22px;box-shadow:0 12px 36px #12231812}h1{font-size:24px;margin:0 0 12px}p{line-height:1.55;color:#526257}.ref{font:13px ui-monospace,monospace;background:#f3f6f3;padding:12px;border-radius:10px;overflow-wrap:anywhere}.status{display:inline-block;padding:6px 10px;border-radius:20px;background:#eaf4ed;color:#17643b;font-size:13px}</style></head><body><main class=\"panel\"><span class=\"status\">NETTIO · " + escapeHtml(status.replace(/_/g, " ")) + "</span><h1>" + safeHeading + "</h1><p>" + safeMessage + "</p><p class=\"ref\">" + safeReference + "</p><p>You can safely close this page and return to Nettio.</p></main></body></html>";
    return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new Response("Payment status is temporarily unavailable. Return to Nettio to check again.", { status: 503 });
  }
}
