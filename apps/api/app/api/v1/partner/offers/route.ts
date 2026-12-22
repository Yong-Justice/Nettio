import {requirePartner} from "@/lib/partner-security";
import {corsPreflight,getServerPool,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(request:Request){
 const c=await requirePartner(request,{active:true,verified:true});if(!c.ok)return withCors(request,c.response);
 const r=await getServerPool().query(
  `select x.id as offer_id,x.offer_sequence,x.distance_m,x.matching_radius_km,x.offered_at,x.expires_at,
          d.id as dispatch_request_id,d.status as dispatch_status,s.name_en as service_name,s.name_fr as service_name_fr,
          o.booking_reference,o.address_text,o.scheduled_for,o.customer_notes
     from public.dispatch_offers x
     join public.dispatch_requests d on d.id=x.request_id
     join public.orders o on o.id=d.order_id
     join public.services s on s.id=d.service_id
    where x.partner_id=$1 and x.status='offered' and x.expires_at>now()
    order by x.offered_at desc`,
  [c.partner.partner.id]
 );
 return withCors(request,Response.json({data:r.rows,meta:{count:r.rowCount}}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
