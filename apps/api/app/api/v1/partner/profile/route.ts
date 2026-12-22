import { requireCustomer } from "@/lib/customer-auth";
import { getServerPool,corsPreflight,jsonError,withCors } from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
const types=new Set(["individual","business","cleaning_team","laundry","waste_operator","equipment_rental","product_supplier","institutional_operator"]);
export async function GET(request:Request){
 const c=await requireCustomer(request);if(!c.ok)return withCors(request,c.response);
 const r=await getServerPool().query(`select id,display_name,legal_name,partner_type,phone,email,verification_status,operating_status,accepting_jobs,service_capacity,average_rating,completed_jobs,active_jobs,created_at from public.partner_profiles where owner_user_id=$1 limit 1`,[c.customer.userId]);
 return withCors(request,Response.json({data:r.rows[0]??null}));
}
export async function POST(request:Request){
 const c=await requireCustomer(request);if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid partner profile.",400,"INVALID_PAYLOAD"))}
 const name=String(b.display_name??"").trim(),legal=String(b.legal_name??"").trim(),type=String(b.partner_type??"");
 if(name.length<2||name.length>140||!types.has(type)||legal.length>180)return withCors(request,jsonError("Enter a partner name and valid partner type.",400,"INVALID_PARTNER_PROFILE"));
 const r=await getServerPool().query(
  `insert into public.partner_profiles(owner_user_id,display_name,legal_name,partner_type,phone,email,verification_status,operating_status,accepting_jobs)
   values($1,$2,$3,$4,$5,$6,'pending_review','paused',false)
   on conflict(owner_user_id) do nothing
   returning id,display_name,partner_type,verification_status,operating_status,accepting_jobs,created_at`,
  [c.customer.userId,name,legal||null,type,c.customer.phone,b.email?String(b.email).trim().toLowerCase():null]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("A partner profile already exists for this customer account.",409,"PARTNER_PROFILE_EXISTS"));
 return withCors(request,Response.json({data:r.rows[0],message:"Your partner profile has been submitted. Nettio must verify your documents before jobs can be accepted."},{status:201}));
}
export async function PATCH(request:Request){
 const c=await requireCustomer(request);if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid partner profile update.",400,"INVALID_PAYLOAD"))}
 const name=String(b.display_name??"").trim(),legal=String(b.legal_name??"").trim();
 if(name.length<2||name.length>140||legal.length>180)return withCors(request,jsonError("Enter a valid partner name.",400,"INVALID_PROFILE"));
 const r=await getServerPool().query(
  `update public.partner_profiles set display_name=$2,legal_name=$3,updated_at=now()
    where owner_user_id=$1 returning id,display_name,legal_name,partner_type,verification_status,operating_status`,
  [c.customer.userId,name,legal||null]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Create a partner profile first.",404,"PARTNER_PROFILE_REQUIRED"));
 return withCors(request,Response.json({data:r.rows[0]}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
