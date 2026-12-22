import { getStaffContext } from "@/lib/staff-security";
import { corsPreflight, withCors } from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(request:Request){
 const context=await getStaffContext(request);
 if(!context.ok)return withCors(request,context.response);
 return withCors(request,Response.json({data:{staff:{id:context.staff.userId,email:context.staff.email,name:context.staff.name,role:context.staff.role,status:"active",twoFactorEnabled:context.staff.twoFactorEnabled,mustEnroll2FA:context.staff.mustEnroll2FA,permissions:context.staff.permissions}}}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
