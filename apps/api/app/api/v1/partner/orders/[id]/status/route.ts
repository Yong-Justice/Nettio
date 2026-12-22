import { requirePartner } from "@/lib/partner-security";
import { auditEvent,corsPreflight,getServerPool,jsonError,withCors } from "@/lib/server-db";

export const runtime="nodejs";
export const dynamic="force-dynamic";

const transitions:Record<string,string[]> = {
  provider_confirmed:["on_the_way"],
  on_the_way:["in_progress"],
  in_progress:["ready_for_return","completed"],
  ready_for_return:["completed"]
};
const messages:Record<string,{en:string;fr:string}> = {
  on_the_way:{en:"Your verified provider is on the way.",fr:"Votre prestataire vérifié est en route."},
  in_progress:{en:"Work on your service request has started.",fr:"La prestation a commencé."},
  ready_for_return:{en:"Your items are ready to be returned.",fr:"Vos articles sont prêts à être restitués."},
  completed:{en:"Your service request has been completed.",fr:"Votre prestation est terminée."}
};

export async function POST(request:Request,{params}:{params:Promise<{id:string}>}) {
  const context=await requirePartner(request,{verified:true});
  if(!context.ok)return withCors(request,context.response);
  const {id}=await params;
  let body:Record<string,unknown>;
  try{body=await request.json()}catch{return withCors(request,jsonError("Invalid job status update.",400,"INVALID_PAYLOAD"))}
  const nextStatus=String(body.status??"");
  if(!Object.prototype.hasOwnProperty.call(messages,nextStatus)){
    return withCors(request,jsonError("Choose a supported service status.",400,"INVALID_ORDER_STATUS"));
  }

  const client=await getServerPool().connect();
  let bookingReference="";
  try{
    await client.query("begin");
    const current=await client.query(
      `select o.id,o.customer_id,o.booking_reference,o.status,o.service_id,
              dr.id as dispatch_request_id,dr.status as dispatch_status,
              p.id as partner_id,p.owner_user_id,p.operating_status,
              accepted.id as accepted_offer_id
         from public.orders o
         join public.dispatch_requests dr on dr.order_id=o.id
         join public.dispatch_offers accepted on accepted.request_id=dr.id and accepted.status='accepted'
         join public.partner_profiles p on p.id=accepted.partner_id
        where o.id=$1 and p.id=$2 and p.owner_user_id=$3
        for update of o,dr,accepted,p`,
      [id,context.partner.partner.id,context.partner.customer.userId]
    );
    if(current.rowCount!==1){
      await client.query("rollback");
      return withCors(request,jsonError("This service job is not assigned to your verified partner account.",404,"PARTNER_JOB_NOT_FOUND"));
    }
    const row=current.rows[0];
    bookingReference=row.booking_reference;
    if(row.operating_status==="suspended"){
      await client.query("rollback");
      return withCors(request,jsonError("Your partner account is suspended. Contact Nettio support about this active job.",403,"PARTNER_SUSPENDED"));
    }
    const allowed=transitions[String(row.status)]??[];
    if(!allowed.includes(nextStatus)){
      await client.query("rollback");
      return withCors(request,jsonError("This status transition is not allowed from the current booking state.",409,"INVALID_STATUS_TRANSITION"));
    }

    await client.query(
      "update public.orders set status=$2,updated_at=now() where id=$1",
      [id,nextStatus]
    );
    await client.query(
      "update public.dispatch_requests set status=$2,updated_at=now(),completed_at=case when $2='completed' then now() else completed_at end where id=$1",
      [row.dispatch_request_id,nextStatus]
    );
    const message=messages[nextStatus];
    await client.query(
      `insert into public.order_status_events
        (order_id,actor_user_id,actor_type,status,public_message_en,public_message_fr,metadata)
       values($1,$2,'partner',$3,$4,$5,$6::jsonb)`,
      [id,context.partner.customer.userId,nextStatus,message.en,message.fr,
       JSON.stringify({partner_id:row.partner_id,booking_reference:row.booking_reference})]
    );
    if(nextStatus==="completed"){
      await client.query(
        `update public.partner_profiles
            set active_jobs=greatest(active_jobs-1,0),
                completed_jobs=completed_jobs+1,
                updated_at=now()
          where id=$1`,
        [row.partner_id]
      );
    }
    await client.query("commit");
    await auditEvent({
      actorId:context.partner.customer.userId,actorRole:"partner",
      action:"partner.job.status_updated",resourceType:"order",resourceId:id,
      requestId:request.headers.get("x-request-id"),
      metadata:{booking_reference:bookingReference,status:nextStatus}
    }).catch(()=>undefined);
    return withCors(request,Response.json({
      data:{order_id:id,booking_reference:bookingReference,status:nextStatus},
      message_en:message.en,message_fr:message.fr
    }));
  }catch{
    await client.query("rollback").catch(()=>undefined);
    return withCors(request,jsonError("Job status could not be updated.",500,"JOB_STATUS_UPDATE_FAILED"));
  }finally{client.release();}
}

export async function OPTIONS(request:Request){return corsPreflight(request);}
