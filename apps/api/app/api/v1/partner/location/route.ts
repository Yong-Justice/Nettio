import {requirePartner} from "@/lib/partner-security";
import {corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request){
 const c=await requirePartner(request,{active:true,verified:true});if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid location.",400,"INVALID_PAYLOAD"))}
 const lat=Number(b.latitude),lng=Number(b.longitude),accuracy=b.accuracy_m==null?null:Number(b.accuracy_m);
 if(!Number.isFinite(lat)||lat< -90||lat>90||!Number.isFinite(lng)||lng< -180||lng>180||(accuracy!==null&&(!Number.isFinite(accuracy)||accuracy<0||accuracy>1000)))return withCors(request,jsonError("Location values are invalid.",400,"INVALID_LOCATION"));
 const r=await getServerPool().query(
  "insert into public.partner_location_updates(partner_id,latitude,longitude,accuracy_m,captured_at,expires_at) values($1,$2,$3,$4,now(),now()+interval '15 minutes') returning id,captured_at,expires_at",
  [c.partner.partner.id,lat,lng,accuracy]
 );
 return withCors(request,Response.json({data:r.rows[0],note:"The location is retained as a short-lived dispatch signal and expires automatically."}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
