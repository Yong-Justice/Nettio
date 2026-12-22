import {requireStaff} from "@/lib/staff-security";
import {corsPreflight,getServerPool,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(request:Request){
 const c=await requireStaff(request,"dashboard.view");if(!c.ok)return withCors(request,c.response);
 const r=await getServerPool().query(`select
  (select count(*)::int from public.services where is_active=true) active_services,
  (select count(*)::int from public.service_areas where is_active=true) active_areas,
  (select count(*)::int from public.area_prices where available=true and published=true) published_prices,
  (select count(*)::int from public.partner_profiles where verification_status='pending_review') pending_partners,
  (select count(*)::int from public.orders where status not in('completed','cancelled','failed')) open_orders,
  (select count(*)::int from public.dispatch_requests where status in('received','finding_provider','unfilled')) open_dispatch,
  (select count(*)::int from public.field_agents where verification_status='pending_review') pending_agents`);
 return withCors(request,Response.json({data:r.rows[0]}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
