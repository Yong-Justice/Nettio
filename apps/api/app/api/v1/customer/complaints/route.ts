import { requireCustomer } from "@/lib/customer-auth";
import { corsPreflight,getServerPool,jsonError,withCors } from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
const categories=["quality","late","property_damage","safety","payment","conduct","other"];

export async function POST(request:Request){
 const c=await requireCustomer(request);if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid complaint.",400,"INVALID_PAYLOAD"))}
 const orderId=b.order_id?String(b.order_id):null,category=String(b.category??"other"),description=String(b.description??"").trim();
 if(!categories.includes(category)||description.length<10||description.length>5000)
  return withCors(request,jsonError("Choose a complaint category and describe the issue.",400,"INVALID_COMPLAINT"));
 if(orderId){
  const r=await getServerPool().query(
   `insert into public.service_complaints(order_id,customer_id,category,description)
    select id,customer_id,$3,$4 from public.orders where id=$1 and customer_id=$2
    returning id,order_id,category,status,created_at`,
   [orderId,c.customer.userId,category,description]
  );
  if(r.rowCount!==1)return withCors(request,jsonError("That booking was not found on your account.",404,"ORDER_NOT_FOUND"));
  return withCors(request,Response.json({data:r.rows[0]},{status:201}));
 }
 const r=await getServerPool().query(
  "insert into public.service_complaints(customer_id,category,description) values($1,$2,$3) returning id,category,status,created_at",
  [c.customer.userId,category,description]
 );
 return withCors(request,Response.json({data:r.rows[0]},{status:201}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
