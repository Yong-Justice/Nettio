import {requireStaff} from "@/lib/staff-security";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(request:Request){
 const c=await requireStaff(request,"dispatch.view");if(!c.ok)return withCors(request,c.response);
 const r=await getServerPool().query(
  `select p.id,p.service_id,p.area_id,s.name_en as service_name,a.city,a.neighborhood,
          p.first_offer_radius_km,p.max_radius_km,p.offer_timeout_seconds,p.max_offer_rounds,
          p.escalation_radius_step_km,p.eta_buffer_minutes,p.auto_dispatch_enabled,p.updated_at
     from public.dispatch_policies p
     left join public.services s on s.id=p.service_id
     left join public.service_areas a on a.id=p.area_id
    order by a.city,a.neighborhood,s.sort_order,s.name_en`
 );
 return withCors(request,Response.json({data:r.rows}));
}
export async function PUT(request:Request){
 const c=await requireStaff(request,"dispatch.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid dispatch policy.",400,"INVALID_PAYLOAD"))}
 const service=b.service_id==null?null:String(b.service_id),area=b.area_id==null?null:String(b.area_id);
 const first=Number(b.first_offer_radius_km??3),max=Number(b.max_radius_km??12),timeout=Number(b.offer_timeout_seconds??180),
  rounds=Number(b.max_offer_rounds??5),step=Number(b.escalation_radius_step_km??2),buffer=Number(b.eta_buffer_minutes??10);
 if((service!==null&&!/^[0-9a-f-]{36}$/i.test(service))||(area!==null&&!/^[0-9a-f-]{36}$/i.test(area))||
    !Number.isFinite(first)||first<=0||!Number.isFinite(max)||max<first||
    !Number.isInteger(timeout)||timeout<30||timeout>1800||
    !Number.isInteger(rounds)||rounds<1||rounds>20||
    !Number.isFinite(step)||step<=0||!Number.isInteger(buffer)||buffer<0||buffer>120)
  return withCors(request,jsonError("Dispatch policy values are outside permitted limits.",400,"INVALID_DISPATCH_POLICY"));
 if(service===null&&area===null)return withCors(request,jsonError("A policy must be scoped to a service, area or both.",400,"POLICY_SCOPE_REQUIRED"));
 const r=await getServerPool().query(
  `insert into public.dispatch_policies(service_id,area_id,first_offer_radius_km,max_radius_km,
      offer_timeout_seconds,max_offer_rounds,escalation_radius_step_km,eta_buffer_minutes,
      auto_dispatch_enabled,updated_by,updated_at)
   values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,now())
   on conflict(service_id,area_id) do update set
      first_offer_radius_km=excluded.first_offer_radius_km,max_radius_km=excluded.max_radius_km,
      offer_timeout_seconds=excluded.offer_timeout_seconds,max_offer_rounds=excluded.max_offer_rounds,
      escalation_radius_step_km=excluded.escalation_radius_step_km,eta_buffer_minutes=excluded.eta_buffer_minutes,
      auto_dispatch_enabled=excluded.auto_dispatch_enabled,updated_by=excluded.updated_by,updated_at=now()
   returning id,service_id,area_id,first_offer_radius_km,max_radius_km,offer_timeout_seconds,
     max_offer_rounds,escalation_radius_step_km,eta_buffer_minutes,auto_dispatch_enabled`,
  [service,area,first,max,timeout,rounds,step,buffer,b.auto_dispatch_enabled===true,c.staff.userId]
 );
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"dispatch.policy.saved",resourceType:"dispatch_policy",resourceId:r.rows[0].id,requestId:request.headers.get("x-request-id"),metadata:{service_id:service,area_id:area,auto_dispatch_enabled:b.auto_dispatch_enabled===true}});
 return withCors(request,Response.json({data:r.rows[0]}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
