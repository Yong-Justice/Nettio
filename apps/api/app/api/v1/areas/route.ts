import { getDatabase, apiError } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const sql = getDatabase();
  if (!sql) return apiError("Service areas are temporarily unavailable.", 503);

  try {
    const areas = await sql`
      select id, city, neighborhood
      from public.service_areas
      where is_active = true
      order by city asc, neighborhood asc
    `;
    return Response.json({ data: areas, meta: { count: areas.length } }, {
      headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" }
    });
  } catch {
    return apiError("Unable to load service areas.", 503);
  }
}
