import { getDatabase, apiError } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const sql = getDatabase();
  if (!sql) return apiError("Pricing is temporarily unavailable.", 503);

  try {
    const prices = await sql`
      select s.slug, s.name_en, s.name_fr, s.unit,
             a.city, a.neighborhood,
             p.unit_price_xaf, p.min_fee_xaf, p.currency_code, p.pricing_basis
      from public.area_prices p
      join public.services s on s.id = p.service_id
      join public.service_areas a on a.id = p.area_id
      where p.available = true
        and p.published = true
        and s.is_active = true
        and a.is_active = true
      order by a.city, a.neighborhood, s.sort_order, s.name_en
    `;
    return Response.json({ data: prices, meta: { count: prices.length, currency: "XAF" } }, {
      headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" }
    });
  } catch {
    return apiError("Unable to load published service prices.", 503);
  }
}
