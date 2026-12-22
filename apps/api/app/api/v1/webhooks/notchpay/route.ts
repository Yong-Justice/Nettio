import { createHmac, timingSafeEqual } from "node:crypto";
import { getServerPool, jsonError } from "@/lib/server-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function validSignature(raw: string, signature: string, secret: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(signature) || !secret) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(raw).digest("hex"), "utf8");
  const actual = Buffer.from(signature, "utf8");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

async function verifyWithNotchPay(providerReference: string): Promise<Record<string, unknown> | null> {
  const key = process.env.NOTCHPAY_PUBLIC_KEY;
  if (!key || !providerReference) return null;
  const response = await fetch(
    "https://api.notchpay.co/payments/" + encodeURIComponent(providerReference),
    { headers: { Authorization: key }, signal: AbortSignal.timeout(12000) }
  );
  if (!response.ok) return null;
  try {
    const parsed = object(await response.json());
    const data = object(parsed.data);
    return Object.keys(object(data.transaction)).length ? object(data.transaction)
      : Object.keys(object(parsed.transaction)).length ? object(parsed.transaction)
      : data;
  } catch {
    return null;
  }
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

  const eventType = String(payload.event ?? "");
  const data = object(payload.data);
  const nested = object(data.transaction);
  const providerReferenceValue = data.reference ?? nested.reference ?? "";
  const merchantReferenceValue = data.merchant_reference ?? nested.merchant_reference ??
    object(data.metadata).nettio_payment_reference ??
    object(nested.metadata).nettio_payment_reference ?? "";
  const providerReference = typeof providerReferenceValue === "string" ? providerReferenceValue : "";
  const merchantReference = typeof merchantReferenceValue === "string" ? merchantReferenceValue : "";

  if (!providerReference && !merchantReference) {
    return Response.json({ received: true, processed: false, reason: "missing_payment_reference" }, { status: 202 });
  }

  const successfulEvent = eventType === "payment.complete";
  const failedEvent = ["payment.failed", "payment.canceled", "payment.expired"].includes(eventType);
  if (!successfulEvent && !failedEvent) {
    return Response.json({ received: true, processed: false, reason: "unsupported_event" });
  }

  try {
    const found = await getServerPool().query(
      `select reference,provider_transaction_id,amount_xaf,status
         from public.payments
        where provider='notchpay'
          and (($1<>'' and reference=$1) or ($2<>'' and provider_transaction_id=$2))
        limit 1`,
      [merchantReference, providerReference]
    );
    if (found.rowCount !== 1) {
      return Response.json({ received: true, processed: false, reason: "payment_not_found" }, { status: 202 });
    }
    const payment = found.rows[0];
    const verifyReference = String(payment.provider_transaction_id || providerReference);
    if (!verifyReference) {
      return Response.json({ received: false, processed: false, reason: "provider_reference_missing" }, { status: 503 });
    }

    const verified = await verifyWithNotchPay(verifyReference);
    if (!verified) return Response.json({ received: false, processed: false }, { status: 503 });

    const verifiedStatus = String(verified.status ?? "").toLowerCase();
    const amount = Number(verified.amount);
    const currency = String(verified.currency ?? "");
    const eventSourceId = payload.id ?? data.id ?? nested.id ?? verifyReference;
    const eventId = eventType + ":" + String(eventSourceId).slice(0, 180);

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
            [payment.reference]
          );
        }
        await client.query("commit");
      } finally {
        client.release();
      }
      return Response.json({ received: true, processed: false, reason: "amount_or_currency_mismatch" });
    }

    if (successfulEvent) {
      if (verifiedStatus !== "complete") {
        return Response.json({ received: true, processed: false, reason: "provider_not_complete" }, { status: 202 });
      }
      const result = await getServerPool().query(
        "select public.confirm_payment('notchpay',$1,$2,$3) as confirmed",
        [eventId, payment.reference, amount]
      );
      return Response.json({ received: true, processed: result.rows[0]?.confirmed === true });
    }

    if (!["failed", "cancelled", "canceled", "expired"].includes(verifiedStatus)) {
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
          [payment.reference]
        );
        changed = updated.rowCount === 1;
      }
      await client.query("commit");
      return Response.json({ received: true, processed: changed });
    } finally {
      client.release();
    }
  } catch {
    return Response.json({ received: false, processed: false }, { status: 503 });
  }
}
