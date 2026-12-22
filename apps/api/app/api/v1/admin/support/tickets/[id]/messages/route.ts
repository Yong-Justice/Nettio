import {requireStaff} from "@/lib/staff-security";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const c=await requireStaff(request,"support.manage");if(!c.ok)return withCors(request,c.response);
 const {id}=await params;let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid support message.",400,"INVALID_PAYLOAD"))}
 const message=String(b.message??"").trim(),internal=b.internal_only===true;
 if(message.length<1||message.length>5000)return withCors(request,jsonError("Message must be between 1 and 5000 characters.",400,"INVALID_MESSAGE"));
 const r=await getServerPool().query(
  `insert into public.support_messages(ticket_id,sender_type,sender_id,message,attachments,internal_only)
   select id,'staff',$2,$3,$4::jsonb,$5 from public.support_tickets where id=$1
   returning id,ticket_id,sender_type,message,internal_only,created_at`,
  [id,c.staff.userId,message,JSON.stringify(Array.isArray(b.attachments)?b.attachments:[]),internal]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Support ticket was not found.",404,"TICKET_NOT_FOUND"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"support.message.sent",resourceType:"support_message",resourceId:r.rows[0].id,requestId:request.headers.get("x-request-id"),metadata:{ticket_id:id,internal_only:internal}});
 return withCors(request,Response.json({data:r.rows[0]},{status:201}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
