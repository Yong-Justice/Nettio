import { requestEmailOtp } from "@/lib/customer-auth";
import { corsPreflight,jsonError,withCors } from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request){
 let body:Record<string,unknown>;try{body=await request.json()}catch{return withCors(request,jsonError("Invalid request.",400,"INVALID_PAYLOAD"))}
 try{
  const result=await requestEmailOtp(String(body.email??""),String(body.purpose??"signup"));
  return withCors(request,Response.json({data:result}));
 }catch(error){
  const message=error instanceof Error?error.message:"Email verification could not be started.";
  const status=message.includes("not configured")?503:message.includes("Too many")?429:400;
  return withCors(request,jsonError(message,status,status===503?"EMAIL_NOT_CONFIGURED":"EMAIL_OTP_REQUEST_REJECTED"));
 }
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
