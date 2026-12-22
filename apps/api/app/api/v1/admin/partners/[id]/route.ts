import { auditEvent,corsPreflight,getServerPool,jsonError,withCors } from "@/lib/server-db";
import { requireStaff } from "@/lib/staff-security";

export const runtime="nodejs";
export const dynamic="force-dynamic";

const verificationStates=new Set(["pending_review","verified","rejected","suspended"]);
const operatingStates=new Set(["active","paused","suspended"]);

export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}) {
  const context=await requireStaff(request);
  if(!context.ok)return withCors(request,context.response);
  const {id}=await params;
  let body:Record<string,unknown>;
  try{body=await request.json()}catch{return withCors(request,jsonError("Invalid partner update.",400,"INVALID_PAYLOAD"))}

  const changingVerification=Object.prototype.hasOwnProperty.call(body,"verification_status");
  const changingOperations=["operating_status","accepting_jobs","service_capacity","response_sla_seconds"].some(k=>Object.prototype.hasOwnProperty.call(body,k));
  if(!changingVerification&&!changingOperations)return withCors(request,jsonError("No partner changes were provided.",400,"EMPTY_UPDATE"));
  const requiredPermissions=[
    ...(changingVerification?["partners.verify"]:[]),
    ...(changingOperations?["partners.manage"]:[])
  ];
  const missing=requiredPermissions.filter(permission=>!context.staff.permissions.includes(permission));
  if(missing.length){
    await auditEvent({actorId:context.staff.userId,actorRole:context.staff.role,action:"permission.denied",resourceType:"partner",resourceId:id,outcome:"denied",requestId:request.headers.get("x-request-id"),metadata:{permissions:missing}}).catch(()=>undefined);
    return withCors(request,jsonError("You do not have permission to make this partner change.",403,"PERMISSION_DENIED"));
  }

  const verification=changingVerification?String(body.verification_status):null;
  const operating=Object.prototype.hasOwnProperty.call(body,"operating_status")?String(body.operating_status):null;
  const accepting=Object.prototype.hasOwnProperty.call(body,"accepting_jobs")?body.accepting_jobs:null;
  const capacity=Object.prototype.hasOwnProperty.call(body,"service_capacity")?Number(body.service_capacity):null;
  const sla=Object.prototype.hasOwnProperty.call(body,"response_sla_seconds")?Number(body.response_sla_seconds):null;
  if(verification!==null&&!verificationStates.has(verification))return withCors(request,jsonError("Invalid partner verification status.",400,"INVALID_VERIFICATION_STATUS"));
  if(operating!==null&&!operatingStates.has(operating))return withCors(request,jsonError("Invalid partner operating status.",400,"INVALID_OPERATING_STATUS"));
  if(accepting!==null&&typeof accepting!=="boolean")return withCors(request,jsonError("accepting_jobs must be true or false.",400,"INVALID_ACCEPTING_STATUS"));
  if(capacity!==null&&(!Number.isInteger(capacity)||capacity<1||capacity>1000))return withCors(request,jsonError("Partner capacity must be between 1 and 1000.",400,"INVALID_CAPACITY"));
  if(sla!==null&&(!Number.isInteger(sla)||sla<30||sla>3600))return withCors(request,jsonError("Response SLA must be between 30 and 3600 seconds.",400,"INVALID_RESPONSE_SLA"));

  const client=await getServerPool().connect();
  try{
    await client.query("begin");
    const current=await client.query(
      `select id,verification_status,operating_status,accepting_jobs,service_capacity
         from public.partner_profiles where id=$1 for update`,
      [id]
    );
    if(current.rowCount!==1){await client.query("rollback");return withCors(request,jsonError("Partner profile was not found.",404,"PARTNER_NOT_FOUND"));}
    const row=current.rows[0];
    let nextVerification=verification??row.verification_status;
    let nextOperating=operating??row.operating_status;
    let nextAccepting=accepting===null?row.accepting_jobs:accepting;
    if(nextVerification!=="verified"){
      nextOperating="paused";
      nextAccepting=false;
    }
    if(nextAccepting===true||nextOperating==="active"){
      if(nextVerification!=="verified"){
        await client.query("rollback");
        return withCors(request,jsonError("Verify the partner before activating job acceptance.",409,"PARTNER_NOT_VERIFIED"));
      }
      const ready=await client.query(
        `select
          exists(select 1 from public.partner_capabilities pc join public.services s on s.id=pc.service_id where pc.partner_id=$1 and pc.enabled=true and s.is_active=true) as has_capability,
          exists(select 1 from public.partner_coverage pc join public.service_areas a on a.id=pc.area_id where pc.partner_id=$1 and pc.enabled=true and a.is_active=true) as has_coverage,
          exists(
            select 1
              from public.partner_capabilities cap
              join public.services svc on svc.id=cap.service_id and svc.is_active=true
              join public.partner_coverage cov on cov.partner_id=cap.partner_id and cov.enabled=true
              join public.service_areas area on area.id=cov.area_id and area.is_active=true
              join public.area_prices price on price.service_id=svc.id and price.area_id=area.id
             where cap.partner_id=$1 and cap.enabled=true
               and price.available=true and price.published=true
          ) as has_published_customer_price,
          exists(select 1 from public.partner_availability pa where pa.partner_id=$1 and pa.enabled=true) as has_availability`,
        [id]
      );
      const config=ready.rows[0];
      if(!config.has_capability||!config.has_coverage||!config.has_published_customer_price||!config.has_availability){
        await client.query("rollback");
        return withCors(request,jsonError("Partner activation requires an active service capability, an active coverage area with a published customer price, and an enabled availability window.",409,"PARTNER_SETUP_INCOMPLETE"));
      }
    }

    const updated=await client.query(
      `update public.partner_profiles
          set verification_status=$2,
              verified_at=case when $2='verified' then coalesce(verified_at,now()) when $2 in ('rejected','suspended') then null else verified_at end,
              operating_status=$3,
              accepting_jobs=$4,
              service_capacity=$5,
              response_sla_seconds=$6,
              updated_at=now()
        where id=$1
        returning id,display_name,partner_type,verification_status,operating_status,accepting_jobs,service_capacity,response_sla_seconds,active_jobs,completed_jobs,verified_at,updated_at`,
      [id,nextVerification,nextOperating,nextAccepting,capacity??row.service_capacity,sla]
    );
    await client.query("commit");
    await auditEvent({
      actorId:context.staff.userId,actorRole:context.staff.role,
      action:"partner.updated",resourceType:"partner",resourceId:id,
      requestId:request.headers.get("x-request-id"),
      metadata:{verification_status:nextVerification,operating_status:nextOperating,accepting_jobs:nextAccepting}
    }).catch(()=>undefined);
    return withCors(request,Response.json({data:updated.rows[0]}));
  }catch{
    await client.query("rollback").catch(()=>undefined);
    return withCors(request,jsonError("Partner update could not be saved.",500,"PARTNER_UPDATE_FAILED"));
  }finally{client.release();}
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
