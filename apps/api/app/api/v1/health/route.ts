import { getDatabase } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const sql = getDatabase();
  if (!sql) {
    return Response.json({
      service: "nettio-api",
      status: "degraded",
      database: "not_configured",
      timestamp: new Date().toISOString()
    }, { status: 503 });
  }

  try {
    await sql`select 1 as ok`;
    return Response.json({
      service: "nettio-api",
      status: "ok",
      database: "connected",
      timestamp: new Date().toISOString()
    });
  } catch {
    return Response.json({
      service: "nettio-api",
      status: "degraded",
      database: "unavailable",
      timestamp: new Date().toISOString()
    }, { status: 503 });
  }
}
