import { refreshCustomerSession } from "@/lib/customer-auth";
import { corsPreflight,jsonError,withCors } from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request){
 let body:Record<string,unknown>;try{body=await request.json()}catch{return withCors(request,jsonError("Invalid session refresh request.",400,"INVALID_PAYLOAD"))}
 try{
  const result=await refreshCustomerSession(String(body.refresh_token??""),request);
  return withCors(request,Response.json({data:result}));
 }catch(error){
  const message=error instanceof Error?error.message:"Session refresh failed.";
  return withCors(request,jsonError(message,401,"CUSTOMER_REFRESH_FAILED"));
 }
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
