import {requireStaff} from "@/lib/staff-security";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request){
 const c=await requireStaff(request,"rentals.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid equipment asset.",400,"INVALID_PAYLOAD"))}
 const partner=String(b.partner_id??""),name=String(b.equipment_name??"").trim(),category=String(b.equipment_category??"").trim(),price=Number(b.rental_price_xaf),deposit=Number(b.deposit_xaf??0);
 if(!/^[0-9a-f-]{36}$/i.test(partner)||name.length<2||name.length>160||category.length<2||category.length>100||!Number.isSafeInteger(price)||price<=0||!Number.isSafeInteger(deposit)||deposit<0)
  return withCors(request,jsonError("Enter a verified partner, equipment details and valid XAF rental price/deposit.",400,"INVALID_RENTAL_ASSET"));
 const r=await getServerPool().query(
  `insert into public.equipment_assets(partner_id,equipment_name,equipment_category,condition_status,rental_price_xaf,deposit_xaf)
   select p.id,$2,$3,'inspection_due',$4,$5 from public.partner_profiles p
    where p.id=$1 and p.verification_status='verified'
   returning id,partner_id,equipment_name,equipment_category,condition_status,rental_price_xaf,deposit_xaf`,
  [partner,name,category,price,deposit]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Equipment can only be registered under a verified partner.",409,"PARTNER_NOT_VERIFIED"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"rental_asset.created",resourceType:"equipment_asset",resourceId:r.rows[0].id,requestId:request.headers.get("x-request-id")});
 return withCors(request,Response.json({data:r.rows[0]},{status:201}));
}
export async function PATCH(request:Request){
 const c=await requireStaff(request,"rentals.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid equipment update.",400,"INVALID_PAYLOAD"))}
 const id=String(b.id??""),status=String(b.condition_status??"");
 if(!id||!["available","maintenance","inspection_due","retired"].includes(status))return withCors(request,jsonError("Asset id or condition status is invalid.",400,"INVALID_ASSET_STATUS"));
 const r=await getServerPool().query("update public.equipment_assets set condition_status=$2 where id=$1 returning id,equipment_name,condition_status",[id,status]);
 if(r.rowCount!==1)return withCors(request,jsonError("Equipment asset was not found.",404,"ASSET_NOT_FOUND"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"rental_asset.status_changed",resourceType:"equipment_asset",resourceId:id,requestId:request.headers.get("x-request-id"),metadata:{status}});
 return withCors(request,Response.json({data:r.rows[0]}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
