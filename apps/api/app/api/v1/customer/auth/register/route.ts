import { customerRegister } from "@/lib/customer-auth";
import { corsPreflight,jsonError,withCors } from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request){
 let body:Record<string,unknown>;try{body=await request.json()}catch{return withCors(request,jsonError("Invalid registration request.",400,"INVALID_PAYLOAD"))}
 try{
  const result=await customerRegister({
   email:String(body.email??""),phone:body.phone==null?"":String(body.phone),
   fullName:String(body.full_name??""),city:String(body.city??""),
   password:String(body.password??""),locale:String(body.locale??"en"),
   verificationToken:String(body.verification_token??"")
  },request);
  return withCors(request,Response.json({data:result},{status:201}));
 }catch(error){
  const message=error instanceof Error?error.message:"Registration failed.";
  const status=message.includes("already exists")?409:400;
  return withCors(request,jsonError(message,status,"CUSTOMER_REGISTRATION_FAILED"));
 }
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
