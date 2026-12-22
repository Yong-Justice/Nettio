import { createHmac, timingSafeEqual } from "node:crypto";
import { getServerPool, jsonError } from "@/lib/server-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function obj(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function validSignature(raw: string, signature: string, secret: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(signature) || !secret) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"), "utf8");
  const actual = Buffer.from(signature, "utf8");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
async function verifyWithNotchPay(reference: string): Promise<Record<string, unknown> | null> {
  const key = process.env.NOTCHPAY_PUBLIC_KEY;
  if (!key) return null;
  const response = await fetch("https://api.notchpay.co/payments/" + encodeURIComponent(reference), {
    headers: { Authorization: key },
    signal: AbortSignal.timeout(12000)
  });
  const raw = await response.text();
  if (!response.ok) return null;
  let parsed: Record<string, unknown>;
  try { parsed = JSON.parse(raw) as Record<string, unknown>; } catch { return null; }
  const data = obj(parsed.data);
  return Object.keys(obj(data.transaction)).length ? obj(data.transaction)
    : Object.keys(obj(parsed.transaction)).length ? obj(parsed.transaction)
    : data;
}

export async function POST(request: Request) {
  const secret = process.env.NOTCHPAY_WEBHOOK_HASH;
  const signature = request.headers.get("x-notch-signature") ?? "";
  const raw = await request.text();
  if (raw.length > 256_000) return jsonError("Webhook payload is too large.", 413, "PAYLOAD_TOO_LARGE");
  if (!secret || !validSignature(raw, signature, secret)) {
    return jsonError("Webhook signature is invalid.", 403, "INVALID_WEBHOOK_SIGNATURE");
  }

  let payload: Record<string, unknown>;
  try { payload = JSON.parse(raw) as Record<string, unknown>; }
  catch { return jsonError("Invalid webhook payload.", 400, "INVALID_WEBHOOK_PAYLOAD"); }

  const eventType = String(payload.event ?? payload.type ?? "");
  const data = obj(payload.data);
  const nested = obj(data.transaction);
  const referenceValue = data.reference ?? nested.reference ?? payload.reference;
  if (typeof referenceValue !== "string" || referenceValue.length < 8 || referenceValue.length > 128) {
    return Response.json({ received: true, processed: false, reason: "missing_reference" }, { status: 202 });
  }
  const reference = referenceValue;
  if (eventType !== "payment.complete" && eventType !== "payment.failed") {
    return Response.json({ received: true, processed: false, reason: "unsupported_event" });
  }

  try {
    const paymentResult = await getServerPool().query(
      "select reference,amount_xaf,status from public.payments where provider='notchpay' and reference=$1 limit 1",
      [reference]
    );
    if (paymentResult.rowCount !== 1) {
      return Response.json({ received: true, processed: false, reason: "payment_not_found" }, { status: 202 });
    }
    const payment = paymentResult.rows[0];
    const verified = await verifyWithNotchPay(reference);
    if (!verified) return Response.json({ received: false, processed: false }, { status: 503 });

    const verifiedStatus = String(verified.status ?? "").toLowerCase();
    const eventIdValue = data.id ?? nested.id ?? payload.id ?? reference;
    const eventId = eventType + ":" + String(eventIdValue).slice(0, 180);
    const amountValue = data.amount ?? nested.amount ?? verified.amount;
    const amount = Number(amountValue);
    const currency = String(data.currency ?? nested.currency ?? verified.currency ?? "");
    if (!Number.isSafeInteger(amount) || amount !== Number(payment.amount_xaf) || currency !== "XAF") {
      const client = await getServerPool().connect();
      try {
        await client.query("begin");
        const inserted = await client.query(
          "insert into public.webhook_events(provider,event_id) values('notchpay',$1) on conflict do nothing returning event_id",
          [eventId]
        );
        if (inserted.rowCount === 1) {
          await client.query(
            "update public.payments set status='review' where provider='notchpay' and reference=$1 and status='pending'",
            [reference]
          );
        }
        await client.query("commit");
      } finally { client.release(); }
      return Response.json({ received: true, processed: false, reason: "amount_or_currency_mismatch" });
    }

    if (eventType === "payment.complete") {
      if (verifiedStatus !== "complete") return Response.json({ received: true, processed: false, reason: "provider_not_complete" }, { status: 202 });
      const result = await getServerPool().query(
        "select public.confirm_payment('notchpay',$1,$2,$3) as confirmed",
        [eventId, reference, amount]
      );
      return Response.json({ received: true, processed: result.rows[0]?.confirmed === true });
    }

    if (verifiedStatus !== "failed" && verifiedStatus !== "cancelled") {
      return Response.json({ received: true, processed: false, reason: "provider_not_failed" }, { status: 202 });
    }
    const client = await getServerPool().connect();
    try {
      await client.query("begin");
      const inserted = await client.query(
        "insert into public.webhook_events(provider,event_id) values('notchpay',$1) on conflict do nothing returning event_id",
        [eventId]
      );
      let changed = false;
      if (inserted.rowCount === 1) {
        const updated = await client.query(
          "update public.payments set status='failed' where provider='notchpay' and reference=$1 and status='pending'",
          [reference]
        );
        changed = updated.rowCount === 1;
      }
      await client.query("commit");
      return Response.json({ received: true, processed: changed });
    } finally { client.release(); }
  } catch {
    return Response.json({ received: false, processed: false }, { status: 503 });
  }
}
