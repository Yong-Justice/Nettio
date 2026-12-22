import { resetCustomerPassword } from "@/lib/customer-auth";
import { corsPreflight,jsonError,withCors } from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request){
 let body:Record<string,unknown>;try{body=await request.json()}catch{return withCors(request,jsonError("Invalid password reset request.",400,"INVALID_PAYLOAD"))}
 try{
  const result=await resetCustomerPassword(
   String(body.email??""),String(body.password??""),String(body.verification_token??"")
  );
  return withCors(request,Response.json({data:result}));
 }catch(error){
  const message=error instanceof Error?error.message:"Password reset failed.";
  const status=message.includes("No verified")?404:400;
  return withCors(request,jsonError(message,status,"CUSTOMER_PASSWORD_RESET_FAILED"));
 }
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
