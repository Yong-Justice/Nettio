import {requireStaff} from "@/lib/staff-security";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
const frequencies=new Set(["weekly","twice_weekly","monthly","custom"]);
const scopes=new Set(["household","estate","commercial","institutional","large_load"]);
export async function POST(request:Request){
 const c=await requireStaff(request,"waste.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid waste collection plan.",400,"INVALID_PAYLOAD"))}
 const area=String(b.area_id??""),frequency=String(b.frequency??""),scope=String(b.service_scope??"");
 const quantity=Number(b.quantity_units??1),price=Number(b.customer_price_xaf),payout=Number(b.partner_payout_xaf??0);
 const customer=b.customer_id?String(b.customer_id):null,partner=b.partner_id?String(b.partner_id):null;
 if(!/^[0-9a-f-]{36}$/i.test(area)||!frequencies.has(frequency)||!scopes.has(scope)||!Number.isFinite(quantity)||quantity<=0||!Number.isSafeInteger(price)||price<=0||!Number.isSafeInteger(payout)||payout<0)
  return withCors(request,jsonError("Area, service scope, frequency, quantity and XAF pricing must be valid.",400,"INVALID_WASTE_PLAN"));
 const r=await getServerPool().query(
  `insert into public.recurring_waste_plans(customer_id,area_id,partner_id,frequency,service_scope,quantity_units,customer_price_xaf,partner_payout_xaf,next_pickup_at,status,disposal_requirements)
   select $1,a.id,p.id,$3,$4,$5,$6,$7,$8,'pending',$9::jsonb
     from public.service_areas a left join public.partner_profiles p on p.id=$2
    where a.id=$10 and a.is_active=true
      and ($2::uuid is null or p.verification_status='verified')
   returning id,customer_id,area_id,partner_id,frequency,service_scope,quantity_units,customer_price_xaf,partner_payout_xaf,next_pickup_at,status`,
  [customer,partner,frequency,scope,quantity,price,payout,b.next_pickup_at??null,JSON.stringify(b.disposal_requirements??{}),area]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("The selected area must be active and any assigned operator must be verified.",409,"WASTE_PLAN_SCOPE_INVALID"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"waste.plan.created",resourceType:"recurring_waste_plan",resourceId:r.rows[0].id,requestId:request.headers.get("x-request-id")});
 return withCors(request,Response.json({data:r.rows[0]},{status:201}));
}
export async function PATCH(request:Request){
 const c=await requireStaff(request,"waste.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid waste plan update.",400,"INVALID_PAYLOAD"))}
 const id=String(b.id??""),status=String(b.status??"");
 if(!id||!["pending","active","paused","cancelled"].includes(status))return withCors(request,jsonError("Waste plan id or status is invalid.",400,"INVALID_WASTE_STATUS"));
 const r=await getServerPool().query("update public.recurring_waste_plans set status=$2 where id=$1 returning id,status,next_pickup_at",[id,status]);
 if(r.rowCount!==1)return withCors(request,jsonError("Waste plan was not found.",404,"WASTE_PLAN_NOT_FOUND"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"waste.plan.status_changed",resourceType:"recurring_waste_plan",resourceId:id,requestId:request.headers.get("x-request-id"),metadata:{status}});
 return withCors(request,Response.json({data:r.rows[0]}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
