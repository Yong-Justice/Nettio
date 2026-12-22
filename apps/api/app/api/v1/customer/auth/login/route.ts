import { customerLogin } from "@/lib/customer-auth";
import { corsPreflight,jsonError,withCors } from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request){
 let body:Record<string,unknown>;try{body=await request.json()}catch{return withCors(request,jsonError("Invalid sign-in request.",400,"INVALID_PAYLOAD"))}
 try{
  const result=await customerLogin(String(body.phone??""),String(body.password??""),request);
  return withCors(request,Response.json({data:result}));
 }catch(error){
  const message=error instanceof Error?error.message:"Sign-in failed.";
  const status=message.includes("Too many attempts")?429:401;
  return withCors(request,jsonError(message,status,"CUSTOMER_SIGNIN_FAILED"));
 }
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
