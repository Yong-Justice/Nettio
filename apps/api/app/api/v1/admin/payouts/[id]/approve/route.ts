import {requireStaff} from "@/lib/staff-security";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const c=await requireStaff(request,"payouts.manage");if(!c.ok)return withCors(request,c.response);
 const {id}=await params;
 const r=await getServerPool().query(
  "update public.partner_payouts set status='approved',approved_by=$2,approved_at=now() where id=$1 and status='draft' returning id,partner_id,payout_reference,net_payout_xaf,status,approved_at",
  [id,c.staff.userId]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Payout draft was not found or is no longer awaiting approval.",409,"PAYOUT_NOT_DRAFT"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"partner.payout.approved",resourceType:"partner_payout",resourceId:id,requestId:request.headers.get("x-request-id")});
 return withCors(request,Response.json({data:r.rows[0],note:"Approved for processing only; transfer has not yet been confirmed."}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
