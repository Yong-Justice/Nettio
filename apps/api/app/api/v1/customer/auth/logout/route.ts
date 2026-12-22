import { requireCustomer,revokeCustomerSession } from "@/lib/customer-auth";
import { corsPreflight,withCors } from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request){
 const context=await requireCustomer(request);
 if(!context.ok)return withCors(request,context.response);
 await revokeCustomerSession(context.customer.userId,context.customer.sessionId);
 return withCors(request,Response.json({data:{signedOut:true}}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
