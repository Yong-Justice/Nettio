import {requireStaff} from "@/lib/staff-security";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const c=await requireStaff(request,"payouts.manage");if(!c.ok)return withCors(request,c.response);
 const {id}=await params;let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid payout processing details.",400,"INVALID_PAYLOAD"))}
 const method=String(b.payout_method??""),reference=String(b.provider_reference??"").trim(),phone=String(b.recipient_phone??"").trim(),name=String(b.recipient_name??"").trim();
 if(!["mtn_momo","orange_money","bank_transfer","manual"].includes(method)||reference.length<3||reference.length>180||phone.length>40||name.length>160)
  return withCors(request,jsonError("A valid payout method and provider transfer reference are required.",400,"INVALID_PAYOUT_TRANSFER"));
 const r=await getServerPool().query(
  `update public.partner_payouts set status='processing',payout_method=$2,provider_reference=$3,recipient_phone=$4,recipient_name=$5
    where id=$1 and status='approved'
    returning id,partner_id,payout_reference,net_payout_xaf,status,payout_method,provider_reference`,
  [id,method,reference,phone||null,name||null]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Payout must be approved before processing.",409,"PAYOUT_NOT_APPROVED"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"partner.payout.processing",resourceType:"partner_payout",resourceId:id,requestId:request.headers.get("x-request-id"),metadata:{payout_method:method,provider_reference:reference}});
 return withCors(request,Response.json({data:r.rows[0],note:"Marked as processing only. Mark it paid only after a verified provider confirmation."}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
