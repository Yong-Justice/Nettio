import { requireCustomer } from "@/lib/customer-auth";
import { corsPreflight, getServerPool, jsonError, withCors } from "@/lib/server-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ reference: string }> }) {
  const context = await requireCustomer(request);
  if (!context.ok) return withCors(request, context.response);
  const { reference } = await params;
  if (!/^PAY-[A-Z0-9-]{8,80}$/.test(reference)) {
    return withCors(request, jsonError("Invalid payment reference.", 400, "INVALID_PAYMENT_REFERENCE"));
  }
  const result = await getServerPool().query(
    `select p.reference,p.provider,p.amount_xaf,p.status,p.checkout_url,p.checkout_created_at,
            coalesce(o.customer_id,po.customer_id) as customer_id
       from public.payments p
       left join public.orders o on o.id=p.order_id
       left join public.customer_product_orders po on po.id=p.product_order_id
      where p.reference=$1
      limit 1`,
    [reference]
  );
  if (result.rowCount !== 1 || result.rows[0].customer_id !== context.customer.userId) {
    return withCors(request, jsonError("Payment was not found for this customer.", 404, "PAYMENT_NOT_FOUND"));
  }
  const row = result.rows[0];
  return withCors(request, Response.json({
    data: {
      reference: row.reference, provider: row.provider, amount_xaf: row.amount_xaf,
      currency: "XAF", status: row.status,
      checkout_url: row.status === "pending" ? row.checkout_url : null,
      checkout_created_at: row.checkout_created_at
    }
  }));
}

export async function OPTIONS(request: Request) { return corsPreflight(request); }
