import { createHash,randomBytes } from "node:crypto";
import { requireCustomer } from "@/lib/customer-auth";
import { corsPreflight,getServerPool,jsonError,withCors } from "@/lib/server-db";

export const runtime="nodejs";
export const dynamic="force-dynamic";

function makeReference(){return "NP"+Date.now().toString(36).toUpperCase()+randomBytes(4).toString("hex").toUpperCase();}
function validUuid(v:string){return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);}

export async function GET(request:Request){
 const c=await requireCustomer(request);if(!c.ok)return withCors(request,c.response);
 const r=await getServerPool().query(
  `select o.id,o.order_reference,o.status,o.currency_code,o.subtotal_xaf,o.delivery_fee_xaf,o.total_xaf,
          o.delivery_address,o.customer_notes,o.requested_at,o.delivered_at,
          p.provider,p.reference as payment_reference,p.status as payment_status,
          (select jsonb_agg(jsonb_build_object('product_id',i.product_id,'quantity',i.quantity,
             'unit_price_xaf',i.retail_unit_price_xaf,'line_total_xaf',i.line_total_xaf,'product',i.product_name_snapshot))
             from public.customer_product_order_items i where i.product_order_id=o.id) as items
     from public.customer_product_orders o
     left join public.payments p on p.product_order_id=o.id
    where o.customer_id=$1
    order by o.created_at desc limit 100`,
  [c.customer.userId]
 );
 return withCors(request,Response.json({data:r.rows,meta:{count:r.rowCount,currency:"XAF"}}));
}

export async function POST(request:Request){
 const c=await requireCustomer(request);if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid product order.",400,"INVALID_PAYLOAD"))}
 const areaId=String(b.area_id??""),address=String(b.delivery_address??"").trim(),
       notes=String(b.customer_notes??"").trim(),provider=String(b.payment_provider??"notchpay").toLowerCase(),
       items=Array.isArray(b.items)?b.items:[];
 const key=(request.headers.get("idempotency-key")??"").trim();
 if(!validUuid(areaId)||address.length<8||address.length>500||notes.length>1000||items.length<1||items.length>30)
  return withCors(request,jsonError("Choose a valid delivery area, address and 1–30 products.",400,"INVALID_PRODUCT_ORDER"));
 if(!key||key.length<12||key.length>128)return withCors(request,jsonError("A unique Idempotency-Key is required.",400,"IDEMPOTENCY_KEY_REQUIRED"));
 if(!["notchpay","saspay"].includes(provider))return withCors(request,jsonError("Choose NotchPay or SasPay.",400,"INVALID_PAYMENT_PROVIDER"));
 const normalized=new Map<string,number>();
 for(const item of items){
  const row=item as Record<string,unknown>,id=String(row.product_id??""),quantity=Number(row.quantity);
  if(!validUuid(id)||!Number.isSafeInteger(quantity)||quantity<1||quantity>1000)
   return withCors(request,jsonError("Every product must have a valid ID and a whole-number quantity from 1 to 1000.",400,"INVALID_PRODUCT_LINE"));
  normalized.set(id,(normalized.get(id)??0)+quantity);
 }
 if(normalized.size!==items.length)return withCors(request,jsonError("Do not repeat the same product line; combine its quantity.",400,"DUPLICATE_PRODUCT_LINE"));
 const requestHash=createHash("sha256").update(JSON.stringify({areaId,address,notes,provider,items:[...normalized.entries()].sort()})).digest("hex");
 const client=await getServerPool().connect();
 try{
  await client.query("begin");
  const prior=await client.query(
   "select request_hash,response_body from nettio_auth.customer_idempotency where customer_id=$1 and idempotency_key=$2 for update",
   [c.customer.userId,key]
  );
  if(prior.rowCount===1){
   if(prior.rows[0].request_hash!==requestHash){await client.query("rollback");return withCors(request,jsonError("This key was already used for another request.",409,"IDEMPOTENCY_CONFLICT"));}
   await client.query("commit");return withCors(request,Response.json({data:prior.rows[0].response_body,meta:{idempotentReplay:true}}));
  }

  const area=await client.query("select id from public.service_areas where id=$1 and is_active=true",[areaId]);
  if(area.rowCount!==1){await client.query("rollback");return withCors(request,jsonError("Delivery is not available in this area yet.",409,"DELIVERY_AREA_UNAVAILABLE"));}
  const delivery=await client.query(
   `select p.unit_price_xaf,p.min_fee_xaf
      from public.area_prices p
      join public.services s on s.id=p.service_id
     where p.area_id=$1 and s.slug='pickup-delivery' and s.is_active=true
       and p.available=true and p.published=true
     limit 1`,[areaId]
  );
  if(delivery.rowCount!==1){await client.query("rollback");return withCors(request,jsonError("Delivery pricing has not been configured for this area yet. Contact Nettio before ordering.",409,"DELIVERY_PRICE_UNAVAILABLE"));}
  const ids=[...normalized.keys()];
  const catalogue=await client.query(
   `select p.id,p.name_en,p.name_fr,p.nettio_retail_price_xaf,stock.supplier_cost_xaf
      from public.catalog_products p
      cross join lateral (
        select min(sl.supplier_cost_xaf) as supplier_cost_xaf
          from public.supplier_listings sl
          join public.product_suppliers ps on ps.id=sl.supplier_id
         where sl.product_id=p.id
           and ps.verification_status='verified'
           and sl.availability_status='available'
           and sl.last_confirmed_at>now()-interval '24 hours'
      ) stock
     where p.id=any($1::uuid[]) and p.is_published=true
       and stock.supplier_cost_xaf is not null
     for update of p`,[ids]
  );
    if(catalogue.rowCount!==ids.length){await client.query("rollback");return withCors(request,jsonError("One or more products are unavailable or supplier stock needs reconfirmation. Refresh the catalogue.",409,"PRODUCT_STOCK_UNCONFIRMED"));}
  const map=new Map(catalogue.rows.map(x=>[x.id,x]));
  const lineItems=[...normalized.entries()].map(([id,quantity])=>{
   const p=map.get(id);const unit=Number(p.nettio_retail_price_xaf);
   const line=unit*quantity;if(!Number.isSafeInteger(line)||line>2_000_000_000)throw new Error("PRODUCT_TOTAL_LIMIT");
   return {id,quantity,unit,line,cost:Number(p.supplier_cost_xaf),name:{en:p.name_en,fr:p.name_fr}};
  });
  const subtotal=lineItems.reduce((sum,x)=>sum+x.line,0);
  const deliveryFee=Math.max(Number(delivery.rows[0].unit_price_xaf),Number(delivery.rows[0].min_fee_xaf));
  const total=subtotal+deliveryFee;
  if(!Number.isSafeInteger(total)||total>2_000_000_000)throw new Error("PRODUCT_TOTAL_LIMIT");
  const orderRef=makeReference(),paymentRef="PAY-"+orderRef;
  const created=await client.query(
   `insert into public.customer_product_orders
      (customer_id,order_reference,status,currency_code,subtotal_xaf,delivery_fee_xaf,total_xaf,delivery_address,customer_notes,area_id,idempotency_key)
    values($1,$2,'requested','XAF',$3,$4,$5,$6,$7,$8,$9)
    returning id,order_reference,status,subtotal_xaf,delivery_fee_xaf,total_xaf,delivery_address,area_id,requested_at`,
   [c.customer.userId,orderRef,subtotal,deliveryFee,total,address,notes||null,areaId,key]
  );
  const order=created.rows[0];
  for(const item of lineItems){
   await client.query(
    `insert into public.customer_product_order_items
       (product_order_id,product_id,quantity,retail_unit_price_xaf,supplier_cost_snapshot_xaf,product_name_snapshot,line_total_xaf)
     values($1,$2,$3,$4,$5,$6::jsonb,$7)`,
    [order.id,item.id,item.quantity,item.unit,item.cost,JSON.stringify(item.name),item.line]
   );
  }
  await client.query(
   "insert into public.payments(order_id,product_order_id,provider,reference,amount_xaf,status) values(null,$1,$2,$3,$4,'pending')",
   [order.id,provider,paymentRef,total]
  );
  const response={
   order,payment:{provider,reference:paymentRef,amount_xaf:total,currency:"XAF",status:"pending",checkout_ready:false},
   next_step:"payment_initialisation_required",
   message_en:"Your order has been received. Supplier procurement starts only after verified payment and stock confirmation.",
   message_fr:"Votre commande a été reçue. L'approvisionnement commence uniquement après confirmation du paiement et du stock."
  };
  await client.query(
   "insert into nettio_auth.customer_idempotency(customer_id,idempotency_key,request_hash,response_body,resource_id) values($1,$2,$3,$4::jsonb,$5)",
   [c.customer.userId,key,requestHash,JSON.stringify(response),order.id]
  );
  await client.query("commit");
  return withCors(request,Response.json({data:response},{status:201}));
 }catch(e){
  await client.query("rollback").catch(()=>undefined);
  if(e instanceof Error&&e.message==="PRODUCT_TOTAL_LIMIT")return withCors(request,jsonError("The order total is above the allowed limit.",400,"ORDER_TOTAL_LIMIT"));
  return withCors(request,jsonError("The product order could not be created.",500,"PRODUCT_ORDER_FAILED"));
 }finally{client.release();}
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
