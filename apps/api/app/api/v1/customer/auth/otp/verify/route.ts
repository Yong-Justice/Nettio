import { verifyPhoneOtp } from "@/lib/customer-auth";
import { corsPreflight,jsonError,withCors } from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request){
 let body:Record<string,unknown>;try{body=await request.json()}catch{return withCors(request,jsonError("Invalid verification request.",400,"INVALID_PAYLOAD"))}
 try{
  const result=await verifyPhoneOtp(String(body.phone??""),String(body.purpose??"signup"),String(body.code??""));
  return withCors(request,Response.json({data:result}));
 }catch(error){
  const message=error instanceof Error?error.message:"Phone verification failed.";
  return withCors(request,jsonError(message,400,"OTP_VERIFICATION_FAILED"));
 }
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
