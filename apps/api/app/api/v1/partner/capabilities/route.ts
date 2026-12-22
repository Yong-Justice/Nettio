import {requirePartner} from "@/lib/partner-security";
import {corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
const modes=new Set(["fixed","unit","hourly","weight","per_item","per_bin","per_route","site_quote","inspection_required"]);
export async function GET(request:Request){
 const c=await requirePartner(request);if(!c.ok)return withCors(request,c.response);
 const r=await getServerPool().query(`select pc.id,pc.service_id,s.slug,s.name_en,s.name_fr,pc.pricing_mode,pc.partner_base_price_xaf,pc.enabled from public.partner_capabilities pc join public.services s on s.id=pc.service_id where pc.partner_id=$1 order by s.sort_order,s.name_en`,[c.partner.partner.id]);
 return withCors(request,Response.json({data:r.rows}));
}
export async function POST(request:Request){
 const c=await requirePartner(request);if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid capability.",400,"INVALID_PAYLOAD"))}
 const service=String(b.service_id??""),mode=String(b.pricing_mode??"");
 const base=b.partner_base_price_xaf==null?null:Number(b.partner_base_price_xaf);
 if(!/^[0-9a-f-]{36}$/i.test(service)||!modes.has(mode)||(base!==null&&(!Number.isSafeInteger(base)||base<0)))return withCors(request,jsonError("Select a valid service, pricing method and partner base price.",400,"INVALID_CAPABILITY"));
 const r=await getServerPool().query(
  `insert into public.partner_capabilities(partner_id,service_id,pricing_mode,partner_base_price_xaf,enabled)
   values($1,$2,$3,$4,true)
   on conflict(partner_id,service_id) do update set pricing_mode=excluded.pricing_mode,partner_base_price_xaf=excluded.partner_base_price_xaf,enabled=true
   returning id,partner_id,service_id,pricing_mode,partner_base_price_xaf,enabled`,
  [c.partner.partner.id,service,mode,base]
 );
 return withCors(request,Response.json({data:r.rows[0]},{status:201}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
