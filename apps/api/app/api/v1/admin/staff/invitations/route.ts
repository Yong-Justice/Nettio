import { randomBytes,createHash } from "node:crypto";
import { requireStaff } from "@/lib/staff-security";
import { auditEvent,corsPreflight,getServerPool,jsonError,withCors } from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
const roles=new Set(["admin","operations_manager","dispatcher","finance_admin","support","sales","inventory_manager","moderator","marketing","auditor","laundry_manager","cleaning_manager","rental_manager","catalogue_manager","partner_manager","collector","field_agent"]);
export async function POST(request:Request){
 const context=await requireStaff(request,"staff.manage");if(!context.ok)return withCors(request,context.response);
 let body:Record<string,unknown>;try{body=await request.json()}catch{return withCors(request,jsonError("Invalid invitation payload.",400,"INVALID_PAYLOAD"))}
 const email=String(body.email??"").trim().toLowerCase(),name=String(body.name??"").trim(),role=String(body.role??"");
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||name.length<2||name.length>120||!roles.has(role))
  return withCors(request,jsonError("Enter a valid email, name and staff role.",400,"INVALID_INVITATION"));
 const rawToken=randomBytes(32).toString("base64url"),hash=createHash("sha256").update(rawToken,"utf8").digest("hex");
 const result=await getServerPool().query(
  `insert into nettio_auth.staff_access_tokens(purpose,email,display_name,role,token_hash,expires_at,created_by)
   values('invite',$1,$2,$3,$4,now()+interval '48 hours',$5) returning id,expires_at`,
  [email,name,role,hash,context.staff.userId]
 );
 const url=`${(process.env.ADMIN_APP_URL??"").replace(/\/$/,"")}/accept-invite?token=${encodeURIComponent(rawToken)}`;
 await auditEvent({actorId:context.staff.userId,actorRole:context.staff.role,action:"staff.invitation.created",resourceType:"staff_access_token",resourceId:result.rows[0].id,requestId:request.headers.get("x-request-id"),metadata:{email,role,expiresAt:result.rows[0].expires_at}});
 return withCors(request,Response.json({data:{invitationId:result.rows[0].id,email,role,expiresAt:result.rows[0].expires_at,inviteUrl:url,note:"This link is shown only once. Send it directly to the invited person."}},{status:201}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
