import { requireCustomer } from "@/lib/customer-auth";
import { corsPreflight,getServerPool,jsonError,withCors } from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(request:Request){
 const context=await requireCustomer(request);
 if(!context.ok)return withCors(request,context.response);
 return withCors(request,Response.json({data:{
  id:context.customer.userId,email:context.customer.email,phone:context.customer.phone,
  full_name:context.customer.fullName,city:context.customer.city,locale:context.customer.locale
 }}));
}
export async function PATCH(request:Request){
 const c=await requireCustomer(request);if(!c.ok)return withCors(request,c.response);
 let body:Record<string,unknown>;try{body=await request.json()}catch{return withCors(request,jsonError("Invalid profile update.",400,"INVALID_PAYLOAD"))}
 const fullName=String(body.full_name??"").trim();
 const city=String(body.city??"").trim();
 const phone=String(body.phone??"").trim().replace(/\s/g,"")||null;
 if(fullName.length<2||fullName.length>120||city.length<2||city.length>100||
    (phone!==null&&!/^\+237[26][0-9]{8}$/.test(phone))){
  return withCors(request,jsonError("Enter a valid full name, city and optional Cameroon phone number.",400,"INVALID_PROFILE"));
 }
 if(!c.customer.email && phone!==c.customer.phone){
  return withCors(request,jsonError("Add and verify an email address before changing the phone number on a legacy phone-only account.",409,"EMAIL_REQUIRED_FOR_PHONE_CHANGE"));
 }
 try{
  const result=await getServerPool().query(
   `update public.users set full_name=$2,city=$3,phone=$4,phone_verified_at=case when phone is distinct from $4 then null else phone_verified_at end
      where id=$1
      returning id,email,phone,full_name,city,locale`,
   [c.customer.userId,fullName,city,phone]
  );
  if(result.rowCount!==1)return withCors(request,jsonError("Customer profile was not found.",404,"CUSTOMER_NOT_FOUND"));
  const row=result.rows[0];
  return withCors(request,Response.json({data:{
   id:row.id,email:row.email,phone:row.phone,full_name:row.full_name,city:row.city,locale:row.locale
  }}));
 }catch(error){
  const message=error instanceof Error?error.message:"Profile could not be updated.";
  const status=message.includes("users_email_lower_uidx")||message.includes("users_phone_key")?409:400;
  return withCors(request,jsonError(status===409?"That phone number is already linked to another account.":message,status,"PROFILE_UPDATE_FAILED"));
 }
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
