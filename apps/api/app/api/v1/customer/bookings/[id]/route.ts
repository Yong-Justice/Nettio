import {requireCustomer} from "@/lib/customer-auth";
import {corsPreflight, getServerPool, withCors, jsonError} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 const c=await requireCustomer(request);if(!c.ok)return withCors(request,c.response);
 const {id}=await params;
 const booking=await getServerPool().query(
  `select o.id,o.booking_reference,o.status,o.quantity,o.total_xaf,o.price_snapshot,o.service_details,
          o.address_text,o.customer_notes,o.scheduled_for,o.created_at,o.updated_at,
          s.name_en as service_name_en,s.name_fr as service_name_fr,
          a.city,a.neighborhood
     from public.orders o join public.services s on s.id=o.service_id
     join public.service_areas a on a.id=o.area_id
    where o.id=$1 and o.customer_id=$2 limit 1`,
  [id,c.customer.userId]
 );
 if(booking.rowCount!==1)return withCors(request,jsonError("Booking was not found.",404,"BOOKING_NOT_FOUND"));
 const events=await getServerPool().query(
  `select status,public_message_en,public_message_fr,created_at
     from public.order_status_events
    where order_id=$1
    order by created_at asc`,
  [id]
 );
 const payment=await getServerPool().query(
  "select provider,reference,amount_xaf,status from public.payments where order_id=$1 order by id desc limit 1",[id]
 );
 return withCors(request,Response.json({data:{booking:booking.rows[0],payment:payment.rows[0]??null,timeline:events.rows}}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
