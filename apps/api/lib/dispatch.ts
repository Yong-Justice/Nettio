import type { PoolClient } from "pg";
import { getServerPool } from "@/lib/server-db";

export type DispatchAdvanceResult =
  | { state: "active_offer"; requestId: string; offerId: string; partnerId: string; expiresAt: string; offerSequence: number; matchingRadiusKm: number; distanceM: number | null }
  | { state: "waiting"; requestId: string; offerId: string; expiresAt: string; partnerId: string; offerSequence: number; matchingRadiusKm: number; distanceM: number | null }
  | { state: "unfilled"; requestId: string; message: string }
  | { state: "not_ready"; requestId: string; message: string }
  | { state: "not_found"; requestId: string };

const distanceSql =
  "2 * 6371000 * asin(sqrt(least(1, " +
  "power(sin(radians(loc.latitude - $1::numeric) / 2), 2) + " +
  "cos(radians($1::numeric)) * cos(radians(loc.latitude)) * " +
  "power(sin(radians(loc.longitude - $2::numeric) / 2), 2))))";

export async function advanceDispatchRequest(requestId: string): Promise<DispatchAdvanceResult> {
  const client = await getServerPool().connect();
  try {
    await client.query("begin");
    const found = await client.query(
      "select d.id,d.order_id,d.service_id,d.area_id,d.status,d.matching_radius_km," +
      "o.customer_latitude,o.customer_longitude,o.customer_id,o.status as order_status " +
      "from public.dispatch_requests d left join public.orders o on o.id=d.order_id " +
      "where d.id=$1 for update of d",
      [requestId]
    );

    if (found.rowCount !== 1) {
      await client.query("rollback");
      return { state: "not_found", requestId };
    }

    const request = found.rows[0];
    if (!request.order_id || !["received", "finding_provider"].includes(request.order_status)) {
      await client.query("rollback");
      return { state: "not_ready", requestId, message: "Payment must be confirmed before provider matching begins." };
    }
    if (["provider_confirmed","agent_assigned","on_the_way","in_progress","ready_for_return","completed","cancelled"].includes(request.status)) {
      await client.query("rollback");
      return { state: "not_ready", requestId, message: "This dispatch request is no longer accepting provider offers." };
    }

    const active = await client.query(
      "select id,partner_id,expires_at,offer_sequence,matching_radius_km,distance_m from public.dispatch_offers " +
      "where request_id=$1 and status='offered' and expires_at>now() order by offer_sequence desc limit 1",
      [requestId]
    );
    if (active.rowCount === 1) {
      await client.query("commit");
      const row = active.rows[0];
      return {
        state: "waiting", requestId, offerId: row.id, partnerId: row.partner_id,
        expiresAt: new Date(row.expires_at).toISOString(),
        offerSequence: row.offer_sequence,
        matchingRadiusKm: Number(row.matching_radius_km),
        distanceM: row.distance_m == null ? null : Number(row.distance_m)
      };
    }

    await client.query(
      "update public.dispatch_offers set status='expired',responded_at=coalesce(responded_at,now()),response_source='timeout' " +
      "where request_id=$1 and status='offered' and expires_at<=now()",
      [requestId]
    );

    const policyResult = await client.query(
      "select first_offer_radius_km,max_radius_km,offer_timeout_seconds,max_offer_rounds,escalation_radius_step_km " +
      "from public.dispatch_policies " +
      "where (service_id=$1 or service_id is null) and (area_id=$2 or area_id is null) " +
      "and (service_id is not null or area_id is not null) " +
      "order by case when service_id=$1 and area_id=$2 then 0 " +
      "when service_id=$1 and area_id is null then 1 " +
      "when service_id is null and area_id=$2 then 2 else 3 end limit 1",
      [request.service_id, request.area_id]
    );
    const policy = policyResult.rows[0] ?? {
      first_offer_radius_km: 3, max_radius_km: 12, offer_timeout_seconds: 180,
      max_offer_rounds: 5, escalation_radius_step_km: 2
    };

    const counts = await client.query(
      "select count(*)::int as count,max(matching_radius_km)::numeric as last_radius " +
      "from public.dispatch_offers where request_id=$1",
      [requestId]
    );
    const sequence = Number(counts.rows[0].count) + 1;
    let radius = counts.rows[0].last_radius == null
      ? Number(policy.first_offer_radius_km)
      : Math.min(Number(policy.max_radius_km), Number(counts.rows[0].last_radius) + Number(policy.escalation_radius_step_km));

    if (sequence > Number(policy.max_offer_rounds)) {
      await markUnfilled(client, requestId, request.order_id);
      await client.query("commit");
      return { state: "unfilled", requestId, message: "No suitable provider accepted within the configured dispatch rounds." };
    }

    let candidate: any = null;
    while (radius <= Number(policy.max_radius_km)) {
      const sql =
        "select p.id as partner_id,pcov.priority," +
        "case when $1::numeric is null or $2::numeric is null or loc.latitude is null then null " +
        "else round(" + distanceSql + ")::int end as distance_m " +
        "from public.partner_profiles p " +
        "join public.partner_capabilities cap on cap.partner_id=p.id and cap.service_id=$3 and cap.enabled=true " +
        "join public.partner_coverage pcov on pcov.partner_id=p.id and pcov.area_id=$4 and pcov.enabled=true " +
        "join public.dispatch_requests d on d.id=$5 " +
        "left join public.orders o on o.id=d.order_id " +
        "left join lateral (select l.latitude,l.longitude from public.partner_location_updates l " +
        "where l.partner_id=p.id and l.expires_at>now() order by l.captured_at desc limit 1) loc on true " +
        "where p.verification_status='verified' and p.operating_status='active' and p.accepting_jobs=true " +
        "and p.active_jobs<p.service_capacity " +
        "and not exists(select 1 from public.dispatch_offers prev where prev.request_id=$5 and prev.partner_id=p.id) " +
        "and (not exists(select 1 from public.partner_availability any_hours where any_hours.partner_id=p.id and any_hours.enabled=true) " +
        "or exists(select 1 from public.partner_availability hours where hours.partner_id=p.id and hours.enabled=true " +
        "and hours.weekday=extract(dow from timezone('Africa/Douala',now()))::smallint " +
        "and hours.starts_at<=timezone('Africa/Douala',now())::time and hours.ends_at>timezone('Africa/Douala',now())::time)) " +
        "and (o.customer_latitude is null or o.customer_longitude is null or loc.latitude is null or (" + distanceSql + ") <= $6*1000) " +
        "and (o.customer_latitude is null or o.customer_longitude is null or loc.latitude is null or (" + distanceSql + ") <= pcov.radius_km*1000) " +
        "order by distance_m asc nulls last,pcov.priority asc,p.response_rate desc nulls last,p.completed_jobs desc,p.created_at asc limit 1";
      const match = await client.query(sql, [
        request.customer_latitude, request.customer_longitude, request.service_id,
        request.area_id, requestId, radius
      ]);
      if (match.rowCount === 1) {
        candidate = match.rows[0];
        break;
      }
      if (radius >= Number(policy.max_radius_km)) break;
      radius = Math.min(Number(policy.max_radius_km), radius + Number(policy.escalation_radius_step_km));
    }

    if (!candidate) {
      await markUnfilled(client, requestId, request.order_id);
      await client.query("commit");
      return { state: "unfilled", requestId, message: "No verified, available provider covers this request at the configured maximum radius." };
    }

    const offerResult = await client.query(
      "insert into public.dispatch_offers(request_id,partner_id,offer_sequence,distance_m,matching_radius_km,status,expires_at) " +
      "values($1,$2,$3,$4,$5,'offered',now()+($6::int*interval '1 second')) " +
      "returning id,partner_id,offer_sequence,matching_radius_km,distance_m,expires_at",
      [requestId, candidate.partner_id, sequence, candidate.distance_m, radius, Number(policy.offer_timeout_seconds)]
    );
    await client.query(
      "update public.dispatch_requests set status='finding_provider',matching_radius_km=$2," +
      "started_matching_at=coalesce(started_matching_at,now()),updated_at=now() where id=$1",
      [requestId, radius]
    );
    await client.query(
      "update public.orders set status='finding_provider',updated_at=now() where id=$1 and status='received'",
      [request.order_id]
    );
    await client.query(
      "insert into public.order_status_events(order_id,actor_type,status,public_message_en,public_message_fr,metadata) " +
      "values($1,'system','finding_provider'," +
      "'Nettio is contacting a suitable provider in your area.'," +
      "'Nettio contacte un prestataire adapté dans votre zone.'," +
      "jsonb_build_object('dispatch_request_id',$2,'offer_sequence',$3))",
      [request.order_id, requestId, sequence]
    );
    await client.query("commit");

    const offer = offerResult.rows[0];
    return {
      state: "active_offer", requestId, offerId: offer.id, partnerId: offer.partner_id,
      expiresAt: new Date(offer.expires_at).toISOString(),
      offerSequence: offer.offer_sequence,
      matchingRadiusKm: Number(offer.matching_radius_km),
      distanceM: offer.distance_m == null ? null : Number(offer.distance_m)
    };
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function markUnfilled(client: PoolClient, requestId: string, orderId: string) {
  await client.query("update public.dispatch_requests set status='unfilled',updated_at=now() where id=$1",[requestId]);
  await client.query("update public.orders set status='finding_provider',updated_at=now() where id=$1 and status='received'",[orderId]);
  await client.query(
    "insert into public.order_status_events(order_id,actor_type,status,public_message_en,public_message_fr,metadata) " +
    "values($1,'system','finding_provider'," +
    "'We could not automatically find a suitable provider. Nettio support will review the request.'," +
    "'Nous n’avons pas trouvé automatiquement de prestataire adapté. Le support Nettio va examiner la demande.'," +
    "jsonb_build_object('dispatch_request_id',$2,'dispatch_status','unfilled'))",
    [orderId, requestId]
  );
}
