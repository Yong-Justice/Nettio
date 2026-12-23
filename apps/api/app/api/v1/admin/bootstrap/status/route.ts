import { getServerPool,corsPreflight,withCors } from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(request:Request){
 try{
  const result=await getServerPool().query(`select
   (select count(*)::int from nettio_auth.staff_members where role='super_admin' and status='active') as admins,
   (select count(*)::int from nettio_auth.staff_access_tokens where purpose='bootstrap' and status='active' and expires_at>now()) as tokens`);
  const row=result.rows[0];
  return withCors(request,Response.json({data:{setupRequired:row.admins===0&&row.tokens>0,setupCompleted:row.admins>0}}));
 }catch(error){
  console.error("Nettio bootstrap status query failed", {
   name:error instanceof Error?error.name:"UnknownError",
   code:typeof error==="object"&&error!==null&&"code" in error?String((error as {code?:unknown}).code??""):"",
   message:error instanceof Error?error.message:"Unknown database error"
  });
  return withCors(request,Response.json(
   {error:{message:"The setup service could not verify the administrator database state.",code:"BOOTSTRAP_STATUS_UNAVAILABLE"}},
   {status:503}
  ));
 }
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
