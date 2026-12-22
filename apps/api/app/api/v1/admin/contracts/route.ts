import {requireStaff} from "@/lib/staff-security";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
const scopes=new Set(["office_cleaning","institutional_cleaning","event_cleaning","waste_management","mixed_services"]);
export async function POST(request:Request){
 const c=await requireStaff(request,"contracts.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid contract request.",400,"INVALID_PAYLOAD"))}
 const organization=String(b.customer_organization??"").trim(),scope=String(b.service_scope??""),address=String(b.site_address??"").trim();
 const size=b.site_size_m2==null?null:Number(b.site_size_m2),attendance=b.expected_attendance==null?null:Number(b.expected_attendance);
 const quote=b.quote_xaf==null?null:Number(b.quote_xaf);
 if(organization.length<2||organization.length>180||!scopes.has(scope)||address.length<4||address.length>500||
  (size!==null&&(!Number.isFinite(size)||size<=0))||(attendance!==null&&(!Number.isInteger(attendance)||attendance<=0))||
  (quote!==null&&(!Number.isSafeInteger(quote)||quote<0)))
  return withCors(request,jsonError("Provide an organisation, service scope, site address and valid site/quote details.",400,"INVALID_CONTRACT"));
 const partner=b.partner_id?String(b.partner_id):null;
 const r=await getServerPool().query(
  `insert into public.commercial_contracts(customer_user_id,customer_organization,contact_name,contact_phone,service_scope,site_address,site_size_m2,expected_attendance,service_schedule,quote_xaf,partner_id,status,starts_at,ends_at)
   select $1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,p.id,$11,$12,$13
     from (select 1) seed left join public.partner_profiles p on p.id=$14
    where ($14::uuid is null or p.verification_status='verified')
   returning id,customer_organization,service_scope,site_address,site_size_m2,expected_attendance,quote_xaf,partner_id,status,starts_at,ends_at,created_at`,
  [b.customer_user_id??null,organization,b.contact_name?String(b.contact_name).slice(0,140):null,b.contact_phone?String(b.contact_phone).slice(0,40):null,
   scope,address,size,attendance,JSON.stringify(b.service_schedule??{}),quote,String(b.status??"lead"),
   b.starts_at??null,b.ends_at??null,partner]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Assigned partner must be verified.",409,"PARTNER_NOT_VERIFIED"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"commercial_contract.created",resourceType:"commercial_contract",resourceId:r.rows[0].id,requestId:request.headers.get("x-request-id"),metadata:{service_scope:scope}});
 return withCors(request,Response.json({data:r.rows[0]},{status:201}));
}
export async function PATCH(request:Request){
 const c=await requireStaff(request,"contracts.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid contract update.",400,"INVALID_PAYLOAD"))}
 const id=String(b.id??""),status=String(b.status??"");
 const quote=b.quote_xaf==null?null:Number(b.quote_xaf);
 if(!id||!["lead","site_inspection","quoted","accepted","active","completed","cancelled"].includes(status)||(quote!==null&&(!Number.isSafeInteger(quote)||quote<0)))
  return withCors(request,jsonError("Contract status or quote is invalid.",400,"INVALID_CONTRACT_UPDATE"));
 const r=await getServerPool().query(
  "update public.commercial_contracts set status=$2,quote_xaf=coalesce($3,quote_xaf),updated_at=now() where id=$1 returning id,customer_organization,service_scope,status,quote_xaf,starts_at,ends_at",
  [id,status,quote]
 );
 if(r.rowCount!==1)return withCors(request,jsonError("Contract was not found.",404,"CONTRACT_NOT_FOUND"));
 await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"commercial_contract.updated",resourceType:"commercial_contract",resourceId:id,requestId:request.headers.get("x-request-id"),metadata:{status,quote_xaf:quote}});
 return withCors(request,Response.json({data:r.rows[0]}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
