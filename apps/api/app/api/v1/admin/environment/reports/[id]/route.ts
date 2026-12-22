import {requireStaff} from "@/lib/staff-security";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 const c=await requireStaff(request,"environment.manage");if(!c.ok)return withCors(request,c.response);
 const {id}=await params;let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid environmental report update.",400,"INVALID_PAYLOAD"))}
 const status=String(b.status??""),referred=b.referred_to?String(b.referred_to).trim():null;
 if(!["submitted","under_review","referred","campaign","resolved","closed","rejected"].includes(status)||(referred&&referred.length>180))return withCors(request,jsonError("Report status or referral destination is invalid.",400,"INVALID_REPORT_STATUS"));
 const r=await getServerPool().query(
  "update public.environment_reports set status=$2,referred_to=$3,reviewed_by=$4,reviewed_at=now() where id=$1 returning id,report_type,title,status,referred_to,reviewed_at",
  [id,status,referred,c.staff.userId]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Environmental report was not found.",404,"REPORT_NOT_FOUND"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"environment_report.reviewed",resourceType:"environment_report",resourceId:id,requestId:request.headers.get("x-request-id"),metadata:{status,referred_to:referred}});
 return withCors(request,Response.json({data:r.rows[0],note:"A report referral is not a promise that Nettio itself will carry out the cleanup."}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
