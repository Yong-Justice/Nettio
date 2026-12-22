import { randomBytes } from "node:crypto";
import { requireCustomer } from "@/lib/customer-auth";
import { corsPreflight,getServerPool,jsonError,withCors } from "@/lib/server-db";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const categories=["booking","payment","partner","agent","laundry","waste","rental","product","safety","other"];
function ticketRef(){return "NT-SUP-"+Date.now().toString(36).toUpperCase()+randomBytes(3).toString("hex").toUpperCase();}

export async function GET(request:Request){
 const c=await requireCustomer(request);if(!c.ok)return withCors(request,c.response);
 const r=await getServerPool().query(
  `select t.id,t.ticket_reference,t.order_id,t.category,t.subject,t.status,t.priority,t.created_at,t.updated_at,
          coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'sender_type',m.sender_type,'message',m.message,'created_at',m.created_at) order by m.created_at)
            from public.support_messages m where m.ticket_id=t.id and m.internal_only=false),'[]'::jsonb) as messages
     from public.support_tickets t
    where t.customer_id=$1 order by t.updated_at desc limit 100`,[c.customer.userId]
 );
 return withCors(request,Response.json({data:r.rows,meta:{count:r.rowCount}}));
}

export async function POST(request:Request){
 const c=await requireCustomer(request);if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid support request.",400,"INVALID_PAYLOAD"))}
 const category=String(b.category??"other"),subject=String(b.subject??"").trim(),message=String(b.message??"").trim(),orderId=b.order_id?String(b.order_id):null;
 if(!categories.includes(category)||subject.length<4||subject.length>160||message.length<10||message.length>5000)
  return withCors(request,jsonError("Choose a support category and provide a subject and message.",400,"INVALID_SUPPORT_REQUEST"));
 const client=await getServerPool().connect();
 try{
  await client.query("begin");
  if(orderId){
   const own=await client.query("select 1 from public.orders where id=$1 and customer_id=$2 union all select 1 from public.customer_product_orders where id=$1 and customer_id=$2 limit 1",[orderId,c.customer.userId]);
   if(own.rowCount!==1){await client.query("rollback");return withCors(request,jsonError("That order was not found on your account.",404,"ORDER_NOT_FOUND"));}
  }
  const ref=ticketRef();
  const created=await client.query(
   "insert into public.support_tickets(ticket_reference,customer_id,order_id,category,subject) values($1,$2,$3,$4,$5) returning id,ticket_reference,status,created_at",
   [ref,c.customer.userId,orderId,category,subject]
  );
  await client.query(
   "insert into public.support_messages(ticket_id,sender_type,sender_id,message,internal_only) values($1,'customer',$2,$3,false)",
   [created.rows[0].id,c.customer.userId,message]
  );
  await client.query("commit");
  return withCors(request,Response.json({data:created.rows[0]},{status:201}));
 }catch{
  await client.query("rollback").catch(()=>undefined);
  return withCors(request,jsonError("Your support ticket could not be created.",500,"SUPPORT_TICKET_FAILED"));
 }finally{client.release();}
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
