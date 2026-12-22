import { getDatabase, apiError } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const sql = getDatabase();
  if (!sql) return apiError("Catalogue is temporarily unavailable.", 503);

  try {
    const services = await sql`
      select id, slug, division, name_en, name_fr, unit,
             description_en, description_fr
      from public.services
      where is_active = true
      order by sort_order asc, name_en asc
    `;
    return Response.json({ data: services, meta: { count: services.length, currency: "XAF" } }, {
      headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" }
    });
  } catch {
    return apiError("Unable to load the service catalogue.", 503);
  }
}
