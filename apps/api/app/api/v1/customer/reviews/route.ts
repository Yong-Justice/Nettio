import { requireCustomer } from "@/lib/customer-auth";
import { corsPreflight,getServerPool,jsonError,withCors } from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";

export async function POST(request:Request){
 const c=await requireCustomer(request);if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid review.",400,"INVALID_PAYLOAD"))}
 const orderId=String(b.order_id??""),rating=Number(b.rating),reviewText=String(b.review_text??"").trim();
 if(!/^[0-9a-f-]{36}$/i.test(orderId)||!Number.isInteger(rating)||rating<1||rating>5||reviewText.length>2000)
  return withCors(request,jsonError("Provide a completed order, a rating from 1 to 5 and a review under 2,000 characters.",400,"INVALID_REVIEW"));
 const r=await getServerPool().query(
  `insert into public.service_reviews(order_id,customer_id,partner_id,rating,review_text)
   select o.id,o.customer_id,d.accepted_partner_id,$3,$4
     from public.orders o
     left join lateral (
       select x.partner_id as accepted_partner_id
         from public.dispatch_offers x
        where x.request_id=(select dr.id from public.dispatch_requests dr where dr.order_id=o.id limit 1)
          and x.status='accepted'
        order by x.responded_at desc nulls last limit 1
     ) d on true
    where o.id=$1 and o.customer_id=$2 and o.status='completed'
   returning id,order_id,rating,review_text,moderation_status,created_at`,
  [orderId,c.customer.userId,rating,reviewText||null]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Only your completed bookings can be reviewed, and each booking can be reviewed once.",409,"REVIEW_NOT_ALLOWED"));
 return withCors(request,Response.json({data:r.rows[0]},{status:201}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
