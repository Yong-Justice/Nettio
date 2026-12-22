import {requireStaff} from "@/lib/staff-security";
import {auditEvent,corsPreflight,getServerPool,jsonError,withCors} from "@/lib/server-db";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request){
 const c=await requireStaff(request,"payouts.manage");if(!c.ok)return withCors(request,c.response);
 let b:Record<string,unknown>;try{b=await request.json()}catch{return withCors(request,jsonError("Invalid payout draft.",400,"INVALID_PAYLOAD"))}
 const partner=String(b.partner_id??""),start=String(b.period_start??""),end=String(b.period_end??"");
 if(!/^[0-9a-f-]{36}$/i.test(partner)||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(start)||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(end)||start>end)
  return withCors(request,jsonError("Choose a partner and valid payout period.",400,"INVALID_PAYOUT_PERIOD"));
 const client=await getServerPool().connect();
 try{
  await client.query("begin");
  const candidate=await client.query(
   `select o.id,o.total_xaf,o.updated_at,o.service_id,o.area_id,
           r.commission_basis,r.commission_percent,r.fixed_fee_xaf
      from public.orders o
      join public.dispatch_requests d on d.order_id=o.id
      join public.dispatch_offers accepted on accepted.request_id=d.id and accepted.status='accepted'
      left join lateral (
        select cr.commission_basis,cr.commission_percent,cr.fixed_fee_xaf
          from public.partner_commission_rules cr
         where cr.enabled=true and cr.effective_from<=o.updated_at
           and (cr.effective_to is null or cr.effective_to>o.updated_at)
           and (cr.partner_id=$1 or cr.partner_id is null)
           and (cr.service_id=o.service_id or cr.service_id is null)
           and (cr.area_id=o.area_id or cr.area_id is null)
         order by (case when cr.partner_id=$1 then 0 else 1 end),
                  (case when cr.service_id=o.service_id then 0 else 1 end),
                  (case when cr.area_id=o.area_id then 0 else 1 end)
         limit 1
      ) r on true
     where accepted.partner_id=$1 and o.status='completed'
       and o.updated_at::date between $2::date and $3::date
       and not exists(select 1 from public.partner_payout_items pi where pi.order_id=o.id)
     order by o.updated_at,o.id
     for update of o`,
    [partner,start,end]
  );
  if(!candidate.rowCount){await client.query("rollback");return withCors(request,jsonError("No completed, unpaid jobs were found for this partner and period.",409,"NO_PAYOUT_ITEMS"));}
  let gross=0,commission=0;
  const items=[];
  for(const row of candidate.rows){
    if(row.commission_basis==null){await client.query("rollback");return withCors(request,jsonError("A commission rule is missing for one or more completed jobs. Configure commission rules before drafting this payout.",409,"COMMISSION_RULE_MISSING"));}
    const amount=Number(row.total_xaf),percent=Number(row.commission_percent??0),fixed=Number(row.fixed_fee_xaf??0);
    let fee=row.commission_basis==="fixed"?fixed:Math.round(amount*percent/100);
    if(row.commission_basis==="hybrid")fee+=fixed;
    if(!Number.isSafeInteger(amount)||amount<=0||!Number.isSafeInteger(fee)||fee<0||fee>amount){await client.query("rollback");return withCors(request,jsonError("Commission calculation is invalid for one or more jobs.",409,"COMMISSION_INVALID"));}
    gross+=amount;commission+=fee;items.push({orderId:row.id,gross:amount,fee,partnerAmount:amount-fee,rule:{basis:row.commission_basis,percent,fixedFee:fixed}});
  }
  const net=gross-commission;
  if(!Number.isSafeInteger(net)||net<0){await client.query("rollback");return withCors(request,jsonError("Partner payout total is invalid.",409,"PAYOUT_TOTAL_INVALID"));}
  const ref="PAYOUT-"+Date.now().toString(36).toUpperCase();
  const payout=await client.query(
   `insert into public.partner_payouts(partner_id,payout_reference,period_start,period_end,gross_jobs_xaf,commission_xaf,net_payout_xaf,status)
    values($1,$2,$3,$4,$5,$6,$7,'draft')
    returning id,partner_id,payout_reference,period_start,period_end,gross_jobs_xaf,commission_xaf,net_payout_xaf,status,created_at`,
   [partner,ref,start,end,gross,commission,net]
  );
  for(const item of items){
   await client.query(
    "insert into public.partner_payout_items(payout_id,order_id,gross_amount_xaf,commission_amount_xaf,partner_amount_xaf,calculation_snapshot) values($1,$2,$3,$4,$5,$6::jsonb)",
    [payout.rows[0].id,item.orderId,item.gross,item.fee,item.partnerAmount,JSON.stringify(item.rule)]
   );
  }
  await client.query("commit");
  await auditEvent({actorId:c.staff.userId,actorRole:c.staff.role,action:"partner.payout.drafted",resourceType:"partner_payout",resourceId:payout.rows[0].id,requestId:request.headers.get("x-request-id"),metadata:{partner_id:partner,gross,commission,net,item_count:items.length}});
  return withCors(request,Response.json({data:payout.rows[0],meta:{job_count:items.length,currency:"XAF"},note:"Draft only. No money has moved."},{status:201}));
 }catch{
  await client.query("rollback").catch(()=>undefined);
  return withCors(request,jsonError("Payout draft could not be created.",500,"PAYOUT_DRAFT_FAILED"));
 }finally{client.release();}
}
export async function OPTIONS(request:Request){return corsPreflight(request);}
