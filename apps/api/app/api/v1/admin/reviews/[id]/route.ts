import {requireStaff} from "@/lib/staff-security";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 const c=await requireStaff(request,"reviews.manage");if(!c.ok)return withCors(request,c.response);
 const {id}=await params;let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid review moderation.",400,"INVALID_PAYLOAD"))}
 const status=String(b.moderation_status??"");
 if(!["published","hidden","rejected","pending"].includes(status))return withCors(request,jsonError("Review moderation status is invalid.",400,"INVALID_REVIEW_STATUS"));
 const r=await getServerPool().query(
  "update public.service_reviews set moderation_status=$2,moderated_by=$3,moderated_at=now() where id=$1 returning id,order_id,partner_id,rating,moderation_status,moderated_at",
  [id,status,c.staff.userId]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Review was not found.",404,"REVIEW_NOT_FOUND"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"service_review.moderated",resourceType:"service_review",resourceId:id,requestId:request.headers.get("x-request-id"),metadata:{status}});
 return withCors(request,Response.json({data:r.rows[0]}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
