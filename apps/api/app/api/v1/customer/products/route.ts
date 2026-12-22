import { corsPreflight,getServerPool,withCors } from "@/lib/server-db";

export const runtime="nodejs";
export const dynamic="force-dynamic";

export async function GET(request:Request) {
  const result=await getServerPool().query(
    `select p.id,p.sku,p.name_en,p.name_fr,p.category,p.description_en,p.description_fr,
            p.nettio_retail_price_xaf as price_xaf,'XAF' as currency,
            min(sl.last_confirmed_at) as oldest_supplier_confirmation,
            count(distinct sl.supplier_id)::int as confirmed_supplier_count
       from public.catalog_products p
       join public.supplier_listings sl on sl.product_id=p.id
       join public.product_suppliers ps on ps.id=sl.supplier_id
      where p.is_published=true
        and ps.verification_status='verified'
        and sl.availability_status='available'
        and sl.last_confirmed_at > now()-interval '24 hours'
      group by p.id
      order by p.category,p.name_en
      limit 250`
  );
  return withCors(request,Response.json({data:result.rows,meta:{count:result.rowCount,currency:"XAF",stockFreshnessHours:24}}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
