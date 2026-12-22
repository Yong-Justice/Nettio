import { corsPreflight,getServerPool,withCors } from "@/lib/server-db";

export const runtime="nodejs";
export const dynamic="force-dynamic";

// The public Green Map only exposes reviewed reports with approximate coordinates.
// Reporter identity, free-text descriptions and exact street addresses are not returned.
export async function GET(request:Request){
  const result=await getServerPool().query(
    `select r.id,r.report_type,r.title,
            ''::text as description,
            r.status,
            NULL::text as address_text,
            round(r.latitude,3) as latitude,
            round(r.longitude,3) as longitude,
            coalesce(a.city,'') as city,
            coalesce(a.neighborhood,'') as neighborhood,
            r.created_at
       from public.environment_reports r
       left join public.service_areas a on a.id=r.service_area_id
      where r.latitude is not null
        and r.longitude is not null
        and r.status in ('under_review','referred','campaign','resolved','closed')
      order by r.created_at desc
      limit 250`
  );
  return withCors(request,Response.json({data:result.rows,meta:{count:result.rowCount}}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
