import { createHash,randomBytes } from "node:crypto";
import { requireCustomer } from "@/lib/customer-auth";
import { corsPreflight,getServerPool,jsonError,withCors } from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";

function validUuid(value:string){return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);}
function makeReference(){return "NT"+Date.now().toString(36).toUpperCase()+randomBytes(4).toString("hex").toUpperCase();}

export async function GET(request:Request){
 const context=await requireCustomer(request);if(!context.ok)return withCors(request,context.response);
 const result=await getServerPool().query(
  `select o.id,o.booking_reference,o.service_id,o.area_id,o.quantity,o.total_xaf,o.status,
          o.address_text,o.scheduled_for,o.created_at,o.updated_at,
          s.name_en as service_name_en,s.name_fr as service_name_fr,
          a.city,a.neighborhood,
          p.provider as payment_provider,p.reference as payment_reference,p.status as payment_status
     from public.orders o
     join public.services s on s.id=o.service_id
     join public.service_areas a on a.id=o.area_id
     left join public.payments p on p.order_id=o.id
    where o.customer_id=$1
    order by o.created_at desc limit 100`,
  [context.customer.userId]
 );
 return withCors(request,Response.json({data:result.rows,meta:{count:result.rowCount,currency:"XAF"}}));
}

export async function POST(request:Request){
 const context=await requireCustomer(request);if(!context.ok)return withCors(request,context.response);
 let body:Record<string,unknown>;try{body=await request.json()}catch{return withCors(request,jsonError("Invalid booking request.",400,"INVALID_PAYLOAD"))}
 const serviceId=String(body.service_id??""),areaId=String(body.area_id??""),
       quantity=Number(body.quantity),address=String(body.address_text??"").trim(),
       notes=String(body.customer_notes??"").trim(),
       provider=String(body.payment_provider??"notchpay").toLowerCase();
 const key=(request.headers.get("idempotency-key")??"").trim();
 const lat=body.latitude==null?null:Number(body.latitude),lng=body.longitude==null?null:Number(body.longitude);
 if(!validUuid(serviceId)||!validUuid(areaId)||!Number.isFinite(quantity)||quantity<=0||quantity>100000||!address||address.length>500||notes.length>1000)
  return withCors(request,jsonError("Choose a valid service and area, quantity and service address.",400,"INVALID_BOOKING"));
 if(!key||key.length<12||key.length>128)
  return withCors(request,jsonError("A unique Idempotency-Key is required for each booking attempt.",400,"IDEMPOTENCY_KEY_REQUIRED"));
 if(!["notchpay","saspay"].includes(provider))
  return withCors(request,jsonError("Choose NotchPay or Saspay.",400,"INVALID_PAYMENT_PROVIDER"));
 if((lat!==null&&(!Number.isFinite(lat)||lat < -90||lat > 90))||(lng!==null&&(!Number.isFinite(lng)||lng < -180||lng > 180)))
  return withCors(request,jsonError("Location coordinates are invalid.",400,"INVALID_COORDINATES"));
 let scheduled:Date|null=null;
 if(body.scheduled_for!=null){scheduled=new Date(String(body.scheduled_for));if(Number.isNaN(scheduled.getTime())||scheduled.getTime()<Date.now()-60000)return withCors(request,jsonError("The requested service date must be in the future.",400,"INVALID_SCHEDULE"));}
 const requestHash=createHash("sha256").update(JSON.stringify({
  serviceId,areaId,quantity,address,notes,provider,scheduled:scheduled?.toISOString()??null,lat,lng
 })).digest("hex");
 const client=await getServerPool().connect();
 try{
  await client.query("begin");
  const prior=await client.query(
   "select request_hash,response_body from nettio_auth.customer_idempotency where customer_id=$1 and idempotency_key=$2 for update",
   [context.customer.userId,key]
  );
  if(prior.rowCount===1){
   if(prior.rows[0].request_hash!==requestHash){await client.query("rollback");return withCors(request,jsonError("This idempotency key was already used for a different booking.",409,"IDEMPOTENCY_CONFLICT"));}
   await client.query("commit");
   return withCors(request,Response.json({data:prior.rows[0].response_body,meta:{idempotentReplay:true}}));
  }

  const available=await client.query(
   `select s.id,s.slug,a.id as area_id
      from public.services s cross join public.service_areas a
     where s.id=$1 and a.id=$2 and s.is_active=true and a.is_active=true
       and exists(select 1 from public.area_prices p where p.service_id=s.id and p.area_id=a.id and p.available=true and p.published=true)`,
   [serviceId,areaId]
  );
  if(available.rowCount!==1){await client.query("rollback");return withCors(request,jsonError("This service is not currently available in the selected area.",409,"SERVICE_NOT_AVAILABLE"));}

  // The user id comes only from the verified signed session, never from request JSON.
  await client.query("select set_config('app.user_id',$1,true)",[context.customer.userId]);
  const created=await client.query("select * from public.create_order($1::uuid,$2::uuid,$3::numeric)",[serviceId,areaId,quantity]);
  const order=created.rows[0];
  const reference=makeReference();
  const paymentReference=`PAY-${reference}`;
  const updated=await client.query(
   `update public.orders
       set booking_reference=$2,address_text=$3,customer_notes=$4,scheduled_for=$5,
           customer_latitude=$6,customer_longitude=$7,
           service_details=$8::jsonb,updated_at=now(),payment_due_at=now()+interval '20 minutes',
           idempotency_key=$9
     where id=$1
     returning id,booking_reference,service_id,area_id,quantity,total_xaf,status,address_text,scheduled_for,created_at`,
   [order.id,reference,address,notes||null,scheduled,lat,lng,
    JSON.stringify({payment_provider:provider,locale:context.customer.locale}),key]
  );
  await client.query(
   "insert into public.payments(order_id,provider,reference,amount_xaf,status) values($1,$2,$3,$4,'pending')",
   [order.id,provider,paymentReference,order.total_xaf]
  );
  await client.query(
   `insert into public.order_status_events(order_id,actor_user_id,actor_type,status,public_message_en,public_message_fr,metadata)
    values($1,$2,'customer','pending_payment','Nettio received your request. Payment is required before a provider is contacted.','Nettio a reçu votre demande. Le paiement est requis avant de contacter un prestataire.',$3::jsonb)`,
   [order.id,context.customer.userId,JSON.stringify({booking_reference:reference,payment_reference:paymentReference})]
  );
  const response={
   booking:updated.rows[0],
   payment:{provider,reference:paymentReference,amount_xaf:order.total_xaf,currency:"XAF",status:"pending",checkout_ready:false},
   next_step:"payment_initialisation_required",
   message_en:"Your request has been received. Your provider has not yet been contacted; payment checkout must complete first.",
   message_fr:"Votre demande a été reçue. Aucun prestataire n'a encore été contacté ; le paiement doit d'abord être finalisé."
  };
  await client.query(
   `insert into nettio_auth.customer_idempotency(customer_id,idempotency_key,request_hash,response_body,resource_id)
    values($1,$2,$3,$4::jsonb,$5)`,
   [context.customer.userId,key,requestHash,JSON.stringify(response),order.id]
  );
  await client.query("commit");
  return withCors(request,Response.json({data:response},{status:201}));
 }catch(error){
  await client.query("rollback").catch(()=>undefined);
  const message=error instanceof Error?error.message:"Booking could not be created.";
  if(message.includes("service_unavailable_in_area"))return withCors(request,jsonError("This service is not available in the selected area.",409,"SERVICE_NOT_AVAILABLE"));
  return withCors(request,jsonError("Booking could not be created. Please review the details and try again.",500,"BOOKING_FAILED"));
 }finally{client.release();}
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
