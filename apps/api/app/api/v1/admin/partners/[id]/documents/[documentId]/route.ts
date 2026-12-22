import {requireStaff} from "@/lib/staff-security";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function PATCH(request:Request,{params}:{params:Promise<{id:string;documentId:string}>}){
 const c=await requireStaff(request,"partners.verify");if(!c.ok)return withCors(request,c.response);
 const {id,documentId}=await params;let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid document review.",400,"INVALID_PAYLOAD"))}
 const status=String(b.review_status??""),note=String(b.reviewer_note??"").trim();
 if(!["approved","rejected","expired","pending_review"].includes(status)||note.length>1000)return withCors(request,jsonError("Invalid document review status or note.",400,"INVALID_REVIEW"));
 const r=await getServerPool().query(
  `update public.partner_documents set review_status=$3,reviewed_by=$4,reviewed_at=now(),reviewer_note=$5
    where id=$1 and partner_id=$2 returning id,partner_id,document_type,review_status,expires_at,reviewed_at`,
  [documentId,id,status,c.staff.userId,note||null]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Partner document was not found.",404,"DOCUMENT_NOT_FOUND"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"partner.document.reviewed",resourceType:"partner_document",resourceId:documentId,requestId:request.headers.get("x-request-id"),metadata:{partner_id:id,status}});
 return withCors(request,Response.json({data:r.rows[0]}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
