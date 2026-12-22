import {requireStaff} from "@/lib/staff-security";
import {randomBytes} from "node:crypto";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request){
 const c=await requireStaff(request,"support.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid support ticket.",400,"INVALID_PAYLOAD"))}
 const subject=String(b.subject??"").trim(),category=String(b.category??"other"),priority=String(b.priority??"normal");
 if(subject.length<3||subject.length>240||!["booking","payment","partner","agent","laundry","waste","rental","product","safety","other"].includes(category)||!["low","normal","high","urgent"].includes(priority))return withCors(request,jsonError("Ticket subject, category or priority is invalid.",400,"INVALID_TICKET"));
 const ref="NT-SUP-"+randomBytes(4).toString("hex").toUpperCase();
 const r=await getServerPool().query(
  `insert into public.support_tickets(ticket_reference,customer_id,order_id,category,subject,status,priority,assigned_to)
   values($1,$2,$3,$4,$5,'open',$6,$7)
   returning id,ticket_reference,customer_id,order_id,category,subject,status,priority,assigned_to,created_at`,
  [ref,b.customer_id??null,b.order_id??null,category,subject,priority,c.staff.userId]
 );
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"support.ticket.created",resourceType:"support_ticket",resourceId:r.rows[0].id,requestId:request.headers.get("x-request-id")});
 return withCors(request,Response.json({data:r.rows[0]},{status:201}));
}
export async function PATCH(request:Request){
 const c=await requireStaff(request,"support.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid support ticket update.",400,"INVALID_PAYLOAD"))}
 const id=String(b.id??""),status=String(b.status??""),priority=String(b.priority??"normal");
 if(!id||!["open","in_progress","waiting_customer","resolved","closed"].includes(status)||!["low","normal","high","urgent"].includes(priority))return withCors(request,jsonError("Ticket status or priority is invalid.",400,"INVALID_TICKET_UPDATE"));
 const r=await getServerPool().query(
  "update public.support_tickets set status=$2,priority=$3,assigned_to=coalesce($4,assigned_to),updated_at=now(),resolved_at=case when $2 in ('resolved','closed') then now() else null end where id=$1 returning id,ticket_reference,status,priority,assigned_to,resolved_at",
  [id,status,priority,b.assigned_to?String(b.assigned_to):null]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Ticket was not found.",404,"TICKET_NOT_FOUND"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"support.ticket.updated",resourceType:"support_ticket",resourceId:id,requestId:request.headers.get("x-request-id"),metadata:{status,priority}});
 return withCors(request,Response.json({data:r.rows[0]}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
