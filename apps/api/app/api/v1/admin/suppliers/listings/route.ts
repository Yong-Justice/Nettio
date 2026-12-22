import {requireStaff} from "@/lib/staff-security";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request){
 const c=await requireStaff(request,"products.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid supplier listing.",400,"INVALID_PAYLOAD"))}
 const supplier=String(b.supplier_id??""),product=String(b.product_id??""),cost=Number(b.supplier_cost_xaf),availability=String(b.availability_status??"needs_confirmation");
 if(!/^[0-9a-f-]{36}$/i.test(supplier)||!/^[0-9a-f-]{36}$/i.test(product)||!Number.isSafeInteger(cost)||cost<=0||!["available","low_stock","out_of_stock","needs_confirmation"].includes(availability))
  return withCors(request,jsonError("Supplier, product, positive XAF cost and availability are required.",400,"INVALID_SUPPLIER_LISTING"));
 const r=await getServerPool().query(
  `insert into public.supplier_listings(supplier_id,product_id,supplier_cost_xaf,availability_status,last_confirmed_at)
   select s.id,p.id,$3,$4,case when $4='needs_confirmation' then null else now() end
     from public.product_suppliers s cross join public.catalog_products p
    where s.id=$1 and p.id=$2 and s.verification_status='verified'
   on conflict(supplier_id,product_id) do update set supplier_cost_xaf=excluded.supplier_cost_xaf,
     availability_status=excluded.availability_status,last_confirmed_at=excluded.last_confirmed_at
   returning id,supplier_id,product_id,supplier_cost_xaf,availability_status,last_confirmed_at`,
  [supplier,product,cost,availability]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Supplier must be verified and product must exist.",409,"SUPPLIER_NOT_VERIFIED"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"supplier_listing.saved",resourceType:"supplier_listing",resourceId:r.rows[0].id,requestId:request.headers.get("x-request-id"),metadata:{supplier_id:supplier,product_id:product,availability}});
 return withCors(request,Response.json({data:r.rows[0]} ,{status:201}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
