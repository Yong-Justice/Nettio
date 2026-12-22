import { requireCustomer } from "@/lib/customer-auth";
import { corsPreflight,getServerPool,jsonError,withCors } from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";

export async function GET(request:Request){
 const c=await requireCustomer(request);if(!c.ok)return withCors(request,c.response);
 const r=await getServerPool().query(
  `select id,channel,event_type,title_en,title_fr,body_en,body_fr,payload,delivery_status,read_at,created_at
     from public.notification_events
    where recipient_user_id=$1
    order by created_at desc limit 100`,[c.customer.userId]
 );
 return withCors(request,Response.json({data:r.rows,meta:{count:r.rowCount,unread:r.rows.filter(x=>!x.read_at).length}}));
}
export async function PATCH(request:Request){
 const c=await requireCustomer(request);if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid notification update.",400,"INVALID_PAYLOAD"))}
 const id=String(b.id??"");
 if(!/^[0-9a-f-]{36}$/i.test(id))return withCors(request,jsonError("Invalid notification ID.",400,"INVALID_NOTIFICATION"));
 const r=await getServerPool().query(
  "update public.notification_events set read_at=coalesce(read_at,now()),delivery_status=case when delivery_status='sent' then 'read' else delivery_status end where id=$1 and recipient_user_id=$2 returning id,read_at",
  [id,c.customer.userId]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Notification was not found.",404,"NOTIFICATION_NOT_FOUND"));
 return withCors(request,Response.json({data:r.rows[0]}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
