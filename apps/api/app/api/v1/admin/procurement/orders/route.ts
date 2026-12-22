import {randomBytes} from "node:crypto";
import {requireStaff} from "@/lib/staff-security";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request){
 const c=await requireStaff(request,"products.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid purchase order.",400,"INVALID_PAYLOAD"))}
 const supplier=String(b.supplier_id??""),delivery=Number(b.delivery_cost_xaf??0);
 const items=Array.isArray(b.items)?b.items as Record<string,unknown>[]:[];
 if(!/^[0-9a-f-]{36}$/i.test(supplier)||!items.length||items.length>100||!Number.isSafeInteger(delivery)||delivery<0)
  return withCors(request,jsonError("Choose a verified supplier, at least one item and a valid delivery cost.",400,"INVALID_PURCHASE_ORDER"));
 const normalized=[];
 let subtotal=0;
 for(const item of items){
  const product=String(item.product_id??""),quantity=Number(item.quantity),cost=Number(item.unit_cost_xaf);
  if(!/^[0-9a-f-]{36}$/i.test(product)||!Number.isFinite(quantity)||quantity<=0||quantity>100000||!Number.isSafeInteger(cost)||cost<=0)
   return withCors(request,jsonError("Every purchase item must have a product, positive quantity and unit cost.",400,"INVALID_PURCHASE_ITEM"));
  const line=Math.round(quantity*cost);
  if(!Number.isSafeInteger(line)||line<=0)return withCors(request,jsonError("Purchase line total is invalid.",400,"INVALID_PURCHASE_TOTAL"));
  subtotal+=line;normalized.push({product,quantity,cost,line});
 }
 const total=subtotal+delivery;
 if(!Number.isSafeInteger(total)||total<=0)return withCors(request,jsonError("Purchase total is invalid.",400,"INVALID_PURCHASE_TOTAL"));
 const ref="PO-"+Date.now().toString(36).toUpperCase()+"-"+randomBytes(3).toString("hex").toUpperCase();
 const client=await getServerPool().connect();
 try{
  await client.query("begin");
  const supplierCheck=await client.query("select id from public.product_suppliers where id=$1 and verification_status='verified' for update",[supplier]);
  if(supplierCheck.rowCount!==1){await client.query("rollback");return withCors(request,jsonError("Supplier must be verified before procurement.",409,"SUPPLIER_NOT_VERIFIED"));}
  for(const item of normalized){
   const listing=await client.query("select availability_status from public.supplier_listings where supplier_id=$1 and product_id=$2 for update",[supplier,item.product]);
   if(listing.rowCount!==1||!["available","low_stock"].includes(listing.rows[0].availability_status)){
    await client.query("rollback");return withCors(request,jsonError("One or more supplier listings are not confirmed available. Confirm availability before placing the purchase order.",409,"SUPPLIER_STOCK_UNCONFIRMED"));
   }
  }
  const po=await client.query(
   `insert into public.supplier_purchase_orders(supplier_id,purchase_reference,status,subtotal_cost_xaf,delivery_cost_xaf,total_cost_xaf,expected_at,created_by,notes)
    values($1,$2,'draft',$3,$4,$5,$6,$7,$8)
    returning id,purchase_reference,status,subtotal_cost_xaf,delivery_cost_xaf,total_cost_xaf,expected_at,created_at`,
   [supplier,ref,subtotal,delivery,total,b.expected_at??null,c.staff.userId,b.notes?String(b.notes).slice(0,2000):null]
  );
  for(const item of normalized){
   await client.query(
    "insert into public.supplier_purchase_order_items(purchase_order_id,product_id,quantity,unit_cost_xaf,received_quantity,line_cost_xaf) values($1,$2,$3,$4,0,$5)",
    [po.rows[0].id,item.product,item.quantity,item.cost,item.line]
   );
  }
  await client.query("commit");
  await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"supplier.purchase_order.created",resourceType:"supplier_purchase_order",resourceId:po.rows[0].id,requestId:request.headers.get("x-request-id"),metadata:{supplier_id:supplier,total_cost_xaf:total,item_count:normalized.length}});
  return withCors(request,Response.json({data:po.rows[0],meta:{item_count:normalized.length,currency:"XAF"}},{status:201}));
 }catch{
  await client.query("rollback").catch(()=>undefined);
  return withCors(request,jsonError("Purchase order could not be created.",500,"PURCHASE_ORDER_FAILED"));
 }finally{client.release();}
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
