import { requireCustomer } from "@/lib/customer-auth";
import { createProviderCheckout, type PaymentProvider } from "@/lib/payment-provider";
import { corsPreflight, getServerPool, jsonError, withCors } from "@/lib/server-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function validEmail(value: string): boolean {
  return value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export async function POST(request: Request) {
  const context = await requireCustomer(request);
  if (!context.ok) return withCors(request, context.response);

  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return withCors(request, jsonError("Invalid checkout request.", 400, "INVALID_PAYLOAD")); }

  const reference = String(body.payment_reference ?? "").trim();
  const email = String(body.customer_email ?? "").trim().toLowerCase();
  if (!/^PAY-[A-Z0-9-]{8,80}$/.test(reference) || !validEmail(email)) {
    return withCors(request, jsonError("Provide a valid payment reference and email address.", 400, "INVALID_CHECKOUT_DETAILS"));
  }

  const client = await getServerPool().connect();
  try {
    await client.query("begin");
    const locked = await client.query(
      `select p.id,p.reference,p.provider,p.amount_xaf,p.status,p.checkout_url,p.checkout_created_at,
              coalesce(o.customer_id,po.customer_id) as customer_id,
              u.full_name,u.phone
         from public.payments p
         left join public.orders o on o.id=p.order_id
         left join public.customer_product_orders po on po.id=p.product_order_id
         join public.users u on u.id=coalesce(o.customer_id,po.customer_id)
        where p.reference=$1
        for update of p`,
      [reference]
    );
    if (locked.rowCount !== 1 || locked.rows[0].customer_id !== context.customer.userId) {
      await client.query("rollback");
      return withCors(request, jsonError("Payment was not found for this customer.", 404, "PAYMENT_NOT_FOUND"));
    }
    const payment = locked.rows[0];
    if (payment.status !== "pending") {
      await client.query("rollback");
      return withCors(request, jsonError("This payment is no longer awaiting payment.", 409, "PAYMENT_NOT_PENDING"));
    }
    if (payment.checkout_url) {
      await client.query("commit");
      return withCors(request, Response.json({
        data: { reference, provider: payment.provider, amount_xaf: payment.amount_xaf, currency: "XAF",
          status: "pending", checkout_url: payment.checkout_url, reused: true }
      }));
    }

    const provider = String(payment.provider) as PaymentProvider;
    if (provider !== "notchpay" && provider !== "saspay") {
      await client.query("rollback");
      return withCors(request, jsonError("Unsupported payment provider.", 400, "INVALID_PROVIDER"));
    }
    const callback = new URL(process.env.NETTIO_PAYMENT_CALLBACK_URL ?? "");
    callback.searchParams.set("reference", reference);
    callback.searchParams.set("provider", provider);
    const checkout = await createProviderCheckout({
      provider,
      reference,
      amountXaf: Number(payment.amount_xaf),
      customerName: String(payment.full_name),
      customerPhone: String(payment.phone),
      customerEmail: email,
      returnUrl: callback.toString(),
      resourceDescription: "Nettio service booking " + reference
    });
    await client.query(
      `update public.payments
          set checkout_url=$2,provider_transaction_id=$3,checkout_created_at=now(),customer_email=$4
        where id=$1`,
      [payment.id, checkout.checkoutUrl, checkout.providerTransactionId, email]
    );
    await client.query("commit");
    return withCors(request, Response.json({
      data: { reference, provider, amount_xaf: payment.amount_xaf, currency: "XAF",
        status: "pending", checkout_url: checkout.checkoutUrl, reused: false }
    }, { status: 201 }));
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    const message = error instanceof Error ? error.message : "Checkout could not be created.";
    const safe = message.includes("not configured") || message.includes("requires") || message.includes("must be")
      ? message
      : "Checkout could not be created. Confirm that the merchant account supports Cameroon XAF pay-in and try again.";
    return withCors(request, jsonError(safe, 503, "CHECKOUT_UNAVAILABLE"));
  } finally {
    client.release();
  }
}

export async function OPTIONS(request: Request) { return corsPreflight(request); }
