import { requireCustomer } from "@/lib/customer-auth";
import { corsPreflight,withCors } from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(request:Request){
 const context=await requireCustomer(request);
 if(!context.ok)return withCors(request,context.response);
 return withCors(request,Response.json({data:{id:context.customer.userId,phone:context.customer.phone,full_name:context.customer.fullName,locale:context.customer.locale}}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
