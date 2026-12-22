import { getServerPool } from "@/lib/server-db";
import { verifySasPayWebhook } from "@/lib/payment-provider";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function obj(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function parseXaf(value: unknown): number | null {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 1 || Math.floor(amount) !== amount || !Number.isSafeInteger(amount)) return null;
  return amount;
}

export async function POST(request: Request) {
  const secret = process.env.SASPAY_WEBHOOK_SIGNING_SECRET ?? "";
  const signature = request.headers.get("x-webhook-signature") ?? "";
  const timestamp = request.headers.get("x-webhook-timestamp") ?? "";
  const headerEvent = request.headers.get("x-webhook-event") ?? "";
  const raw = await request.text();
  if (raw.length > 256_000) return Response.json({ error: "payload_too_large" }, { status: 413 });
  if (!verifySasPayWebhook(raw, signature, timestamp, secret)) {
    return Response.json({ error: "invalid_signature" }, { status: 403 });
  }

  let payload: Record<string, unknown>;
  try { payload = JSON.parse(raw) as Record<string, unknown>; }
  catch { return Response.json({ error: "invalid_payload" }, { status: 400 }); }

  const eventType = String(payload.event ?? "");
  if (headerEvent && headerEvent !== eventType) return Response.json({ error: "event_header_mismatch" }, { status: 400 });
  if (eventType !== "transaction.success" && eventType !== "transaction.failed" && eventType !== "transaction.cancelled") {
    return Response.json({ received: true, processed: false, reason: "unsupported_event" });
  }

  const data = obj(payload.data);
  const metadata = obj(data.metadata);
  const metadataReference = metadata.nettio_payment_reference ?? metadata.payment_reference;
  const providerId = typeof data.id === "string" ? data.id : "";
  const providerReference = typeof data.reference === "string" ? data.reference : "";
  const referenceFromMeta = typeof metadataReference === "string" ? metadataReference : "";
  const amount = parseXaf(data.amount);
  const currency = String(data.currency ?? "");
  const status = String(data.status ?? "").toUpperCase();
  if (!amount || currency !== "XAF" || !providerId && !providerReference && !referenceFromMeta) {
    return Response.json({ received: true, processed: false, reason: "missing_or_invalid_transaction_fields" }, { status: 202 });
  }

  const client = await getServerPool().connect();
  try {
    await client.query("begin");
    const paymentResult = await client.query(
      `select reference,amount_xaf,status
         from public.payments
        where provider='saspay'
          and (($1<>'' and reference=$1)
            or ($2<>'' and provider_transaction_id=$2)
            or ($3<>'' and reference=$3))
        order by checkout_created_at desc nulls last
        limit 1
        for update`,
      [referenceFromMeta, providerId, providerReference]
    );
    if (paymentResult.rowCount !== 1) {
      await client.query("rollback");
      return Response.json({ received: true, processed: false, reason: "payment_not_correlated" }, { status: 202 });
    }
    const payment = paymentResult.rows[0];
    const eventId = eventType + ":" + (providerId || providerReference);
    if (Number(payment.amount_xaf) !== amount) {
      const inserted = await client.query(
        "insert into public.webhook_events(provider,event_id) values('saspay',$1) on conflict do nothing returning event_id",
        [eventId]
      );
      if (inserted.rowCount === 1) {
        await client.query(
          "update public.payments set status='review' where provider='saspay' and reference=$1 and status='pending'",
          [payment.reference]
        );
      }
      await client.query("commit");
      return Response.json({ received: true, processed: false, reason: "amount_mismatch" });
    }

    if (eventType === "transaction.success") {
      if (status !== "SUCCESS") {
        await client.query("rollback");
        return Response.json({ received: true, processed: false, reason: "provider_not_successful" }, { status: 202 });
      }
      await client.query("commit");
      const result = await getServerPool().query(
        "select public.confirm_payment('saspay',$1,$2,$3) as confirmed",
        [eventId, payment.reference, amount]
      );
      return Response.json({ received: true, processed: result.rows[0]?.confirmed === true });
    }

    const inserted = await client.query(
      "insert into public.webhook_events(provider,event_id) values('saspay',$1) on conflict do nothing returning event_id",
      [eventId]
    );
    let changed = false;
    if (inserted.rowCount === 1 && (status === "FAILED" || status === "CANCELLED")) {
      const updated = await client.query(
        "update public.payments set status='failed' where provider='saspay' and reference=$1 and status='pending'",
        [payment.reference]
      );
      changed = updated.rowCount === 1;
    }
    await client.query("commit");
    return Response.json({ received: true, processed: changed });
  } catch {
    await client.query("rollback").catch(() => undefined);
    return Response.json({ received: false, processed: false }, { status: 503 });
  } finally {
    client.release();
  }
}
