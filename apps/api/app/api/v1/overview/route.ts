import { getDatabase, apiError } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const sql = getDatabase();
  if (!sql) return apiError("Platform overview is temporarily unavailable.", 503);

  try {
    const rows = await sql`
      select
        (select count(*)::int from public.services where is_active = true) as active_services,
        (select count(*)::int from public.service_areas where is_active = true) as active_areas,
        (select count(*)::int from public.area_prices where available = true and published = true) as published_prices
    `;
    return Response.json({
      data: rows[0] ?? { active_services: 0, active_areas: 0, published_prices: 0 },
      meta: { scope: "public_catalogue_summary", sensitive_data: false }
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return apiError("Unable to load the platform overview.", 503);
  }
}
