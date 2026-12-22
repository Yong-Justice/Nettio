import {requirePartner} from "@/lib/partner-security";
import {corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(request:Request){
 const c=await requirePartner(request);if(!c.ok)return withCors(request,c.response);
 const r=await getServerPool().query(`select pc.id,pc.area_id,a.city,a.neighborhood,pc.radius_km,pc.priority,pc.enabled from public.partner_coverage pc join public.service_areas a on a.id=pc.area_id where pc.partner_id=$1 order by a.city,a.neighborhood`,[c.partner.partner.id]);
 return withCors(request,Response.json({data:r.rows}));
}
export async function POST(request:Request){
 const c=await requirePartner(request);if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid coverage.",400,"INVALID_PAYLOAD"))}
 const area=String(b.area_id??""),radius=Number(b.radius_km??3),priority=Number(b.priority??100);
 if(!/^[0-9a-f-]{36}$/i.test(area)||!Number.isFinite(radius)||radius<=0||radius>100||!Number.isSafeInteger(priority)||priority<0||priority>10000)return withCors(request,jsonError("Choose a valid active service area and coverage radius.",400,"INVALID_COVERAGE"));
 const r=await getServerPool().query(
  `insert into public.partner_coverage(partner_id,area_id,radius_km,priority,enabled)
   select $1,a.id,$3,$4,true from public.service_areas a where a.id=$2 and a.is_active=true
   on conflict(partner_id,area_id) do update set radius_km=excluded.radius_km,priority=excluded.priority,enabled=true
   returning id,partner_id,area_id,radius_km,priority,enabled`,
  [c.partner.partner.id,area,radius,priority]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("This service area is not active in Nettio.",409,"AREA_NOT_ACTIVE"));
 return withCors(request,Response.json({data:r.rows[0]},{status:201}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
