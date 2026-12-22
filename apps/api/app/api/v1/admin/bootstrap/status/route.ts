import { getServerPool,corsPreflight,withCors } from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(request:Request){
 try{
  const result=await getServerPool().query(`select
   (select count(*)::int from nettio_auth.staff_members where role='super_admin' and status='active') as admins,
   (select count(*)::int from nettio_auth.staff_access_tokens where purpose='bootstrap' and status='active' and expires_at>now()) as tokens`);
  const row=result.rows[0];
  return withCors(request,Response.json({data:{setupRequired:row.admins===0&&row.tokens>0,setupCompleted:row.admins>0}}));
 }catch{return withCors(request,Response.json({error:{message:"Setup status is unavailable."}},{status:503}));}
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
