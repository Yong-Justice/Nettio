import {requirePartner} from "@/lib/partner-security";
import {advanceDispatchRequest} from "@/lib/dispatch";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const c=await requirePartner(request,{active:true,verified:true});if(!c.ok)return withCors(request,c.response);
 const {id}=await params;
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid offer response.",400,"INVALID_PAYLOAD"))}
 const action=String(b.action??"");
 if(action!=="accept"&&action!=="decline")return withCors(request,jsonError("Choose accept or decline.",400,"INVALID_ACTION"));
 const client=await getServerPool().connect();
 let dispatchRequestId:string|null=null;
 let outcome:"accepted"|"declined"|"expired"="declined";
 try{
  await client.query("begin");
  const result=await client.query(
   `select x.id,x.request_id,x.status,x.expires_at,d.order_id,d.status as request_status,
           p.id as partner_id,p.owner_user_id,p.active_jobs,p.service_capacity,p.verification_status,p.operating_status,p.accepting_jobs
      from public.dispatch_offers x
      join public.dispatch_requests d on d.id=x.request_id
      join public.partner_profiles p on p.id=x.partner_id
     where x.id=$1 and x.partner_id=$2
     for update of x,d,p`,
   [id,c.partner.partner.id]
  );
  if(result.rowCount!==1){await client.query("rollback");return withCors(request,jsonError("This offer is not assigned to your partner account.",404,"OFFER_NOT_FOUND"));}
  const row=result.rows[0];
  dispatchRequestId=row.request_id;
  if(row.owner_user_id!==c.partner.customer.userId){await client.query("rollback");return withCors(request,jsonError("You are not authorised to respond to this offer.",403,"OFFER_FORBIDDEN"));}
  if(row.status!=="offered"||row.request_status!=="finding_provider"){await client.query("rollback");return withCors(request,jsonError("This offer is no longer active.",409,"OFFER_NOT_ACTIVE"));}
  if(new Date(row.expires_at).getTime()<=Date.now()){
   await client.query("update public.dispatch_offers set status='expired',responded_at=now(),response_source='timeout' where id=$1",[id]);
   outcome="expired";
   await client.query("commit");
  }else if(action==="decline"){
   await client.query("update public.dispatch_offers set status='declined',responded_at=now(),response_source='partner_app' where id=$1",[id]);
   outcome="declined";
   await client.query("commit");
  }else{
   if(row.verification_status!=="verified"||row.operating_status!=="active"||row.accepting_jobs!==true){
    await client.query("update public.dispatch_offers set status='declined',responded_at=now(),response_source='system' where id=$1",[id]);
    outcome="declined";
    await client.query("commit");
    return withCors(request,jsonError("Your partner status changed before acceptance. This offer has been released to the next provider.",409,"PARTNER_NO_LONGER_ACCEPTING"));
   }
   if(Number(row.active_jobs)>=Number(row.service_capacity)){
    await client.query("update public.dispatch_offers set status='declined',responded_at=now(),response_source='partner_app' where id=$1",[id]);
    await client.query("commit");
    return withCors(request,jsonError("Your active job capacity is full. The offer has been declined.",409,"PARTNER_AT_CAPACITY"));
   }
   await client.query("update public.dispatch_offers set status='accepted',responded_at=now(),response_source='partner_app' where id=$1",[id]);
   await client.query("update public.dispatch_offers set status='cancelled',responded_at=now(),response_source='system' where request_id=$1 and id<>$2 and status='offered'",[row.request_id,id]);
   await client.query("update public.dispatch_requests set status='provider_confirmed',provider_confirmed_at=now(),updated_at=now() where id=$1",[row.request_id]);
   await client.query("update public.orders set status='provider_confirmed',updated_at=now() where id=$1",[row.order_id]);
   await client.query("update public.partner_profiles set active_jobs=active_jobs+1 where id=$1",[row.partner_id]);
   await client.query(
    `insert into public.order_status_events(order_id,actor_user_id,actor_type,status,public_message_en,public_message_fr,metadata)
     values($1,$2,'partner','provider_confirmed',
       'A verified provider has accepted your request.',
       'Un prestataire vérifié a accepté votre demande.',
       jsonb_build_object('partner_id',$3,'dispatch_request_id',$4))`,
    [row.order_id,c.partner.customer.userId,row.partner_id,row.request_id]
   );
   outcome="accepted";
   await client.query("commit");
  }
 }catch{
  await client.query("rollback").catch(()=>undefined);
  return withCors(request,jsonError("Your response could not be saved. Refresh the offer inbox.",500,"OFFER_RESPONSE_FAILED"));
 }finally{client.release();}

 if(outcome!=="accepted"&&dispatchRequestId){
  try{const next=await advanceDispatchRequest(dispatchRequestId);return withCors(request,Response.json({data:{response:outcome,next}}));}
  catch{return withCors(request,Response.json({data:{response:outcome,next:null,note:"Nettio dispatch will retry this request."}}));}
 }
 await auditEvent({actorId:c.partner.customer.userId,actorRole:"partner",action:"dispatch.offer.accepted",resourceType:"dispatch_offer",resourceId:id,requestId:request.headers.get("x-request-id")}).catch(()=>undefined);
 return withCors(request,Response.json({data:{response:outcome,providerConfirmed:true}}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
