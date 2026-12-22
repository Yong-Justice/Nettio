import {requireStaff} from "@/lib/staff-security";
import {advanceDispatchRequest} from "@/lib/dispatch";
import {corsPreflight,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request){
 const c=await requireStaff(request,"dispatch.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid dispatch request.",400,"INVALID_PAYLOAD"))}
 const id=String(b.dispatch_request_id??"");
 if(!/^[0-9a-f-]{36}$/i.test(id))return withCors(request,jsonError("A valid dispatch request id is required.",400,"INVALID_DISPATCH_REQUEST"));
 try{
  const result=await advanceDispatchRequest(id);
  return withCors(request,Response.json({data:result}));
 }catch{
  return withCors(request,jsonError("Dispatch could not be advanced. Review the request and try again.",500,"DISPATCH_ADVANCE_FAILED"));
 }
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
