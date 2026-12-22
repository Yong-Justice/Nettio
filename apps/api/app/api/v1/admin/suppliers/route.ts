import {requireStaff} from "@/lib/staff-security";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request){
 const c=await requireStaff(request,"products.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid supplier.",400,"INVALID_PAYLOAD"))}
 const name=String(b.supplier_name??"").trim();
 if(name.length<2||name.length>180)return withCors(request,jsonError("Supplier name is required.",400,"INVALID_SUPPLIER"));
 const r=await getServerPool().query(
  `insert into public.product_suppliers(partner_id,supplier_name,supplier_contact,procurement_notes,verification_status)
   values($1,$2,$3,$4,'pending_review')
   returning id,partner_id,supplier_name,supplier_contact,verification_status,created_at`,
  [b.partner_id?String(b.partner_id):null,name,b.supplier_contact?String(b.supplier_contact).slice(0,300):null,b.procurement_notes?String(b.procurement_notes).slice(0,2000):null]
 );
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"supplier.created",resourceType:"product_supplier",resourceId:r.rows[0].id,requestId:request.headers.get("x-request-id")});
 return withCors(request,Response.json({data:r.rows[0]},{status:201}));
}
export async function PATCH(request:Request){
 const c=await requireStaff(request,"products.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid supplier update.",400,"INVALID_PAYLOAD"))}
 const id=String(b.id??""),status=String(b.verification_status??"");
 if(!id||!["pending_review","verified","rejected","suspended"].includes(status))return withCors(request,jsonError("Supplier id or verification status is invalid.",400,"INVALID_SUPPLIER_STATUS"));
 const r=await getServerPool().query("update public.product_suppliers set verification_status=$2 where id=$1 returning id,supplier_name,verification_status",[id,status]);
 if(r.rowCount!==1)return withCors(request,jsonError("Supplier was not found.",404,"SUPPLIER_NOT_FOUND"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"supplier.status_changed",resourceType:"product_supplier",resourceId:id,requestId:request.headers.get("x-request-id"),metadata:{status}});
 return withCors(request,Response.json({data:r.rows[0]}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
