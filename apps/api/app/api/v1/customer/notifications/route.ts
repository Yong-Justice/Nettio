import { requireCustomer } from "@/lib/customer-auth";
import { corsPreflight,getServerPool,jsonError,withCors } from "@/lib/server-db";
export const runtime="nodejs";
export const dynamic="force-dynamic";

export async function GET(request:Request) {
  const context=await requireCustomer(request);
  if(!context.ok)return withCors(request,context.response);
  const result=await getServerPool().query(
    `select id,channel,event_type,title_en,title_fr,body_en,body_fr,payload,delivery_status,read_at,created_at
       from public.notification_events
      where recipient_user_id=$1 and channel='in_app'
      order by created_at desc limit 100`,
    [context.customer.userId]
  );
  const unread=result.rows.filter((row:{read_at:unknown;delivery_status:string}) =>
    row.read_at===null && row.delivery_status!=="read").length;
  return withCors(request,Response.json({data:result.rows,meta:{count:result.rowCount,unread}}));
}

export async function PATCH(request:Request) {
  const context=await requireCustomer(request);
  if(!context.ok)return withCors(request,context.response);
  let body:Record<string,unknown>;
  try{body=await request.json()}catch{return withCors(request,jsonError("Invalid notification update.",400,"INVALID_PAYLOAD"))}

  if(body.mark_all===true) {
    const result=await getServerPool().query(
      `update public.notification_events
          set read_at=coalesce(read_at,now()),
              delivery_status=case when delivery_status='sent' then 'read' else delivery_status end
        where recipient_user_id=$1 and channel='in_app' and read_at is null`,
      [context.customer.userId]
    );
    return withCors(request,Response.json({data:{updated:result.rowCount??0}}));
  }

  const rawIds=Array.isArray(body.ids)?body.ids:body.id?[body.id]:[];
  const ids=[...new Set(rawIds.map(value=>String(value)).filter(value=>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  ))].slice(0,100);
  if(!ids.length)return withCors(request,jsonError("Select one or more notifications.",400,"NOTIFICATION_IDS_REQUIRED"));
  const result=await getServerPool().query(
    `update public.notification_events
        set read_at=coalesce(read_at,now()),
            delivery_status=case when delivery_status='sent' then 'read' else delivery_status end
      where id=any($1::uuid[]) and recipient_user_id=$2 and channel='in_app'
      returning id,read_at`,
    [ids,context.customer.userId]
  );
  return withCors(request,Response.json({data:{updated:result.rowCount??0,notifications:result.rows}}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
