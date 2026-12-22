import {requireStaff} from "@/lib/staff-security";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request){
 const c=await requireStaff(request,"refunds.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid refund request.",400,"INVALID_PAYLOAD"))}
 const paymentId=String(b.payment_id??""),amount=Number(b.amount_xaf),reason=String(b.reason??"").trim();
 if(!paymentId||!Number.isSafeInteger(amount)||amount<=0||reason.length<5||reason.length>1000)return withCors(request,jsonError("Provide a payment, positive XAF refund amount and a reason.",400,"INVALID_REFUND"));
 const client=await getServerPool().connect();
 try{
  await client.query("begin");
  const payment=await client.query("select id,amount_xaf,status from public.payments where id=$1 for update",[paymentId]);
  if(payment.rowCount!==1||payment.rows[0].status!=="successful"){await client.query("rollback");return withCors(request,jsonError("Only successfully paid transactions can be refunded.",409,"PAYMENT_NOT_REFUNDABLE"));}
  const used=await client.query("select coalesce(sum(amount_xaf),0)::int as total from public.payment_refunds where payment_id=$1 and status in ('approved','processing','refunded')",[paymentId]);
  if(Number(used.rows[0].total)+amount>Number(payment.rows[0].amount_xaf)){await client.query("rollback");return withCors(request,jsonError("Refund amount exceeds the remaining refundable balance.",409,"REFUND_EXCEEDS_BALANCE"));}
  const ref="RF-"+Date.now().toString(36).toUpperCase();
  const r=await client.query(
   "insert into public.payment_refunds(payment_id,refund_reference,amount_xaf,reason,status,requested_by) values($1,$2,$3,$4,'requested',$5) returning id,payment_id,refund_reference,amount_xaf,reason,status,created_at",
   [paymentId,ref,amount,reason,c.staff.userId]
  );
  await client.query("commit");
  await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"payment.refund.requested",resourceType:"payment_refund",resourceId:r.rows[0].id,requestId:request.headers.get("x-request-id"),metadata:{payment_id:paymentId,amount_xaf:amount}});
  return withCors(request,Response.json({data:r.rows[0],note:"This records a refund request. It does not move money; provider refund integration and confirmation are still required."},{status:201}));
 }catch{await client.query("rollback").catch(()=>undefined);return withCors(request,jsonError("Refund request could not be recorded.",500,"REFUND_REQUEST_FAILED"));}
 finally{client.release();}
}
export async function PATCH(request:Request){
 const c=await requireStaff(request,"refunds.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid refund update.",400,"INVALID_PAYLOAD"))}
 const id=String(b.id??""),status=String(b.status??"");
 if(!id||!["approved","rejected"].includes(status))return withCors(request,jsonError("Only approve or reject actions are available here.",400,"INVALID_REFUND_STATUS"));
 const r=await getServerPool().query(
  "update public.payment_refunds set status=$2,reviewed_by=$3,reviewed_at=now() where id=$1 and status='requested' returning id,payment_id,refund_reference,amount_xaf,status",
  [id,status,c.staff.userId]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Refund request was not found or already reviewed.",409,"REFUND_NOT_PENDING"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"payment.refund.reviewed",resourceType:"payment_refund",resourceId:id,requestId:request.headers.get("x-request-id"),metadata:{status}});
 return withCors(request,Response.json({data:r.rows[0],note:"Provider confirmation is still required before marking a refund as completed."}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
