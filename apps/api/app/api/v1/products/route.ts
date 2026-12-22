import { corsPreflight, getServerPool, jsonError, withCors } from "@/lib/server-db";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const search = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  const category = (url.searchParams.get("category") ?? "").trim().slice(0, 80);
  const result = await getServerPool().query(
    `select p.id,p.sku,p.name_en,p.name_fr,p.category,p.description_en,p.description_fr,
            p.nettio_retail_price_xaf,p.updated_at,
            exists(
              select 1 from public.supplier_listings sl
              join public.product_suppliers ps on ps.id=sl.supplier_id
              where sl.product_id=p.id and ps.verification_status='verified'
                and sl.availability_status='available'
                and sl.last_confirmed_at > now()-interval '24 hours'
            ) as available_to_order
       from public.catalog_products p
      where p.is_published=true
        and ($1='' or p.name_en ilike '%'||$1||'%' or p.name_fr ilike '%'||$1||'%' or p.category ilike '%'||$1||'%')
        and ($2='' or p.category=$2)
      order by p.category,p.name_en limit 100`,
    [search, category]
  );
  return withCors(request, Response.json({ data: result.rows, meta: { count: result.rowCount, currency: "XAF" } }));
}
export async function OPTIONS(request: Request) { return corsPreflight(request); }
