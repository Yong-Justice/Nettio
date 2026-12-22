import {requireStaff} from "@/lib/staff-security";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 const c=await requireStaff(request,"agents.manage");if(!c.ok)return withCors(request,c.response);
 const {id}=await params;let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid agent update.",400,"INVALID_PAYLOAD"))}
 const verification=String(b.verification_status??""),operating=String(b.operating_status??"");
 if(!["pending_review","verified","rejected","suspended"].includes(verification)||!["active","paused","suspended"].includes(operating))
  return withCors(request,jsonError("Invalid agent status.",400,"INVALID_STATUS"));
 const r=await getServerPool().query(
  `update public.field_agents set verification_status=$2,operating_status=$3,
      updated_at=now() where id=$1
      returning id,display_name,phone,verification_status,operating_status,transport_mode`,
  [id,verification,operating]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Field agent was not found.",404,"AGENT_NOT_FOUND"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"field_agent.status_changed",resourceType:"field_agent",resourceId:id,requestId:request.headers.get("x-request-id"),metadata:{verification,operating}});
 return withCors(request,Response.json({data:r.rows[0]}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
