import {requireStaff} from "@/lib/staff-security";
import {corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
const sections:Record<string,{permission:string;sql:string}>={
 services:{permission:"services.view",sql:`select id,slug,division,name_en,name_fr,unit,description_en,description_fr,is_active,sort_order from public.services order by sort_order,name_en`},
 areas:{permission:"areas.view",sql:`select id,city,neighborhood,is_active,service_radius_km,center_latitude,center_longitude from public.service_areas order by city,neighborhood`},
 pricing:{permission:"pricing.view",sql:`select p.service_id,p.area_id,s.name_en,s.name_fr,s.slug,a.city,a.neighborhood,p.unit_price_xaf,p.min_fee_xaf,p.currency_code,p.pricing_basis,p.available,p.published from public.area_prices p join public.services s on s.id=p.service_id join public.service_areas a on a.id=p.area_id order by a.city,a.neighborhood,s.sort_order,s.name_en`},
 partners:{permission:"partners.view",sql:`select id,display_name,legal_name,partner_type,phone,email,verification_status,operating_status,accepting_jobs,service_capacity,average_rating,completed_jobs,created_at from public.partner_profiles order by created_at desc limit 250`},
 agents:{permission:"agents.view",sql:`select id,display_name,phone,verification_status,operating_status,transport_mode,created_at from public.field_agents order by created_at desc limit 250`},
 bookings:{permission:"bookings.view",sql:`select o.id,o.booking_reference,o.status,o.total_xaf,o.quantity,o.address_text,o.scheduled_for,o.created_at,s.name_en service_name,a.city,a.neighborhood from public.orders o join public.services s on s.id=o.service_id join public.service_areas a on a.id=o.area_id order by o.created_at desc limit 250`},
 dispatch:{permission:"dispatch.view",sql:`select d.id,d.status,d.matching_radius_km,d.eta_minutes,d.created_at,s.name_en service_name,a.city,a.neighborhood,o.booking_reference,(select count(*)::int from public.dispatch_offers x where x.request_id=d.id and x.status='offered') active_offers from public.dispatch_requests d join public.services s on s.id=d.service_id join public.service_areas a on a.id=d.area_id left join public.orders o on o.id=d.order_id order by d.created_at desc limit 250`},
 waste:{permission:"waste.view",sql:`select id,frequency,service_scope,quantity_units,customer_price_xaf,partner_payout_xaf,next_pickup_at,status,created_at from public.recurring_waste_plans order by created_at desc limit 250`},
 contracts:{permission:"contracts.view",sql:`select id,customer_organization,contact_name,contact_phone,service_scope,site_address,site_size_m2,expected_attendance,quote_xaf,status,starts_at,ends_at,created_at from public.commercial_contracts order by created_at desc limit 250`},
 laundry:{permission:"laundry.view",sql:`select id,intake_code,item_count,weight_kg,custody_state,received_at,completed_at,created_at from public.laundry_intakes order by created_at desc limit 250`},
 rentals:{permission:"rentals.view",sql:`select id,partner_id,equipment_name,equipment_category,condition_status,rental_price_xaf,deposit_xaf,created_at from public.equipment_assets order by created_at desc limit 250`},
 products:{permission:"products.view",sql:`select id,sku,name_en,name_fr,category,nettio_retail_price_xaf,is_published,created_at from public.catalog_products order by created_at desc limit 250`},
 payments:{permission:"payments.view",sql:`select id,order_id,provider,reference,amount_xaf,status from public.payments order by id desc limit 250`},
 customers:{permission:"customers.view",sql:`select id,full_name,phone,created_at from public.users order by created_at desc limit 250`},
 staff:{permission:"staff.view",sql:`select auth_user_id,email,display_name,role,status,must_enroll_2fa,last_login_at,created_at from nettio_auth.staff_members order by created_at desc`},
 audit:{permission:"audit.view",sql:`select id,actor_auth_user_id,actor_role,action,resource_type,resource_id,outcome,created_at from nettio_auth.staff_audit_events order by created_at desc limit 250`},
 dispatch_policies:{permission:"dispatch.view",sql:`select p.id,p.first_offer_radius_km,p.max_radius_km,p.offer_timeout_seconds,p.max_offer_rounds,p.escalation_radius_step_km,p.eta_buffer_minutes,p.auto_dispatch_enabled,s.name_en as service_name,a.city,a.neighborhood,p.updated_at from public.dispatch_policies p left join public.services s on s.id=p.service_id left join public.service_areas a on a.id=p.area_id order by a.city,a.neighborhood,s.sort_order,s.name_en`}
};
export async function GET(request:Request){
 const section=new URL(request.url).searchParams.get("section")??"",entry=sections[section];
 if(!entry)return withCors(request,jsonError("Unknown admin workspace section.",404,"UNKNOWN_SECTION"));
 const c=await requireStaff(request,entry.permission);if(!c.ok)return withCors(request,c.response);
 const r=await getServerPool().query(entry.sql);
 return withCors(request,Response.json({data:r.rows,meta:{count:r.rowCount,section}}));
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
