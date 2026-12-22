import {createHash} from "node:crypto";
import {corsPreflight,getServerPool,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(request:Request){
 const token=new URL(request.url).searchParams.get("token")??"";
 if(token.length<32||token.length>256)return withCors(request,Response.json({error:{message:"Invitation link is invalid."}},{status:400}));
 const hash=createHash("sha256").update(token,"utf8").digest("hex");
 const r=await getServerPool().query(`select email,display_name,role,expires_at from nettio_auth.staff_access_tokens where token_hash=$1 and purpose='invite' and status='active' and expires_at>now() limit 1`,[hash]);
 if(r.rowCount!==1)return withCors(request,Response.json({error:{message:"Invitation link is invalid, expired or already used."}},{status:404}));
 const x=r.rows[0];return withCors(request,Response.json({data:{email:x.email,name:x.display_name,role:x.role,expiresAt:x.expires_at}}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
