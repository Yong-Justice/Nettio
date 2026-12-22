import {requirePartner} from "@/lib/partner-security";
import {corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(request:Request){
 const c=await requirePartner(request);if(!c.ok)return withCors(request,c.response);
 const r=await getServerPool().query("select id,weekday,starts_at,ends_at,enabled from public.partner_availability where partner_id=$1 order by weekday,starts_at",[c.partner.partner.id]);
 return withCors(request,Response.json({data:r.rows}));
}
export async function POST(request:Request){
 const c=await requirePartner(request);if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid availability.",400,"INVALID_PAYLOAD"))}
 const day=Number(b.weekday),start=String(b.starts_at??""),end=String(b.ends_at??"");
 if(!Number.isInteger(day)||day<0||day>6||!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(start)||!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(end)||start>=end)
  return withCors(request,jsonError("Enter a valid weekday and time range.",400,"INVALID_AVAILABILITY"));
 const r=await getServerPool().query(
  "insert into public.partner_availability(partner_id,weekday,starts_at,ends_at,enabled) values($1,$2,$3,$4,true) returning id,weekday,starts_at,ends_at,enabled",
  [c.partner.partner.id,day,start,end]
 );
 return withCors(request,Response.json({data:r.rows[0]},{status:201}));
}
export async function DELETE(request:Request){
 const c=await requirePartner(request);if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid availability deletion.",400,"INVALID_PAYLOAD"))}
 const id=String(b.id??"");
 const r=await getServerPool().query("delete from public.partner_availability where id=$1 and partner_id=$2 returning id",[id,c.partner.partner.id]);
 if(r.rowCount!==1)return withCors(request,jsonError("Availability entry not found.",404,"NOT_FOUND"));
 return withCors(request,Response.json({data:{deleted:true}}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
