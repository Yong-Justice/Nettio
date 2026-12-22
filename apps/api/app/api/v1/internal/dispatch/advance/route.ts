import {timingSafeEqual,createHash} from "node:crypto";
import {advanceDispatchRequest} from "@/lib/dispatch";
import {getServerPool,jsonError} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
function authorised(request:Request){
 const expected=process.env.DISPATCH_CRON_SECRET??"",provided=(request.headers.get("authorization")??"").replace(/^Bearer\s+/i,"");
 if(expected.length<32||provided.length<32)return false;
 const a=createHash("sha256").update(expected).digest(),b=createHash("sha256").update(provided).digest();
 return timingSafeEqual(a,b);
}
export async function POST(request:Request){
 if(!authorised(request))return jsonError("Not authorised.",401,"INTERNAL_AUTH_REQUIRED");
 const expired=await getServerPool().query(
  `select distinct request_id from public.dispatch_offers
    where status='offered' and expires_at<=now()
    order by request_id limit 50`
 );
 const results=[];
 for(const row of expired.rows){
  try{results.push(await advanceDispatchRequest(row.request_id));}
  catch{results.push({requestId:row.request_id,state:"retry_required"});}
 }
 return Response.json({data:{processed:results.length,results}});
}
