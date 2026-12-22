import {randomBytes} from "node:crypto";
import {requireStaff} from "@/lib/staff-security";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
const kinds=new Set(["uniform","photo_id","badge","qr_card","vehicle_sticker"]);
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const c=await requireStaff(request,"agents.manage");if(!c.ok)return withCors(request,c.response);
 const {id}=await params;let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid credential issuance.",400,"INVALID_PAYLOAD"))}
 const type=String(b.credential_type??"");if(!kinds.has(type))return withCors(request,jsonError("Choose a valid Nettio credential type.",400,"INVALID_CREDENTIAL_TYPE"));
 const serial="NT-"+type.slice(0,3).toUpperCase()+"-"+randomBytes(5).toString("hex").toUpperCase();
 const r=await getServerPool().query(
  `insert into public.field_agent_credential_issuance(agent_id,credential_type,serial_number,issued_by,expires_at,notes)
   select id,$2,$3,$4,$5,$6 from public.field_agents where id=$1 and verification_status='verified'
   returning id,agent_id,credential_type,serial_number,issued_at,expires_at,status`,
  [id,type,serial,c.staff.userId,b.expires_at??null,b.notes?String(b.notes).slice(0,500):null]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Only verified field agents can receive official Nettio credentials.",409,"AGENT_NOT_VERIFIED"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"field_agent.credential.issued",resourceType:"field_agent_credential",resourceId:r.rows[0].id,requestId:request.headers.get("x-request-id"),metadata:{agent_id:id,credential_type:type,serial_number:serial}});
 return withCors(request,Response.json({data:r.rows[0]},{status:201}));
}
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 const c=await requireStaff(request,"agents.manage");if(!c.ok)return withCors(request,c.response);
 const {id}=await params;let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid credential update.",400,"INVALID_PAYLOAD"))}
 const credentialId=String(b.credential_id??""),status=String(b.status??"");
 if(!credentialId||!["returned","revoked","lost"].includes(status))return withCors(request,jsonError("Credential id and a valid revocation/return status are required.",400,"INVALID_CREDENTIAL_UPDATE"));
 const r=await getServerPool().query(
  `update public.field_agent_credential_issuance set status=$3,
      returned_at=case when $3='returned' then now() else returned_at end,
      revoked_at=case when $3 in ('revoked','lost') then now() else revoked_at end
    where id=$1 and agent_id=$2 returning id,agent_id,credential_type,serial_number,status,returned_at,revoked_at`,
  [credentialId,id,status]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Issued credential was not found.",404,"CREDENTIAL_NOT_FOUND"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"field_agent.credential.status_changed",resourceType:"field_agent_credential",resourceId:credentialId,requestId:request.headers.get("x-request-id"),metadata:{agent_id:id,status}});
 return withCors(request,Response.json({data:r.rows[0]}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
