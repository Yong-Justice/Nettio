import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { corsPreflight, getServerPool, withCors } from "@/lib/server-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sha256(value: string) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export async function POST(request: Request) {
  const expected = process.env.NETTIO_BOOTSTRAP_ISSUER_SECRET ?? "";
  const supplied = request.headers.get("x-nettio-bootstrap-issuer") ?? "";
  const authorised = expected.length >= 32 &&
    timingSafeEqual(
      createHash("sha256").update(supplied, "utf8").digest(),
      createHash("sha256").update(expected, "utf8").digest()
    );

  if (!authorised) {
    return withCors(request, Response.json(
      { error: { message: "This operation is not authorised." } },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    ));
  }

  const client = await getServerPool().connect();
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(hashtext('nettio:first-super-admin-bootstrap'))");

    const state = await client.query(`
      select
        (select count(*)::int from nettio_auth.staff_members
          where role='super_admin' and status='active') as admins,
        (select count(*)::int from nettio_auth.staff_access_tokens
          where purpose='bootstrap' and status='active' and expires_at>now()) as tokens
    `);

    if (Number(state.rows[0]?.admins ?? 0) > 0) {
      await client.query("rollback");
      return withCors(request, Response.json(
        { error: { message: "Initial administrator setup has already been completed." } },
        { status: 409, headers: { "Cache-Control": "no-store" } }
      ));
    }
    if (Number(state.rows[0]?.tokens ?? 0) > 0) {
      await client.query("rollback");
      return withCors(request, Response.json(
        { error: { message: "A valid first-administrator setup token has already been issued." } },
        { status: 409, headers: { "Cache-Control": "no-store" } }
      ));
    }

    const token = randomBytes(32).toString("base64url");
    const inserted = await client.query(
      `insert into nettio_auth.staff_access_tokens
        (purpose, role, token_hash, expires_at, created_by)
       values ('bootstrap','super_admin',$1,now()+interval '24 hours','protected-bootstrap-issuer')
       returning expires_at`,
      [sha256(token)]
    );
    await client.query(
      `insert into nettio_auth.staff_audit_events
        (action,resource_type,outcome,metadata)
       values ('bootstrap.token_issued','staff_access_token','success',
         jsonb_build_object('expires_at',$1::text))`,
      [inserted.rows[0].expires_at]
    );
    await client.query("commit");

    return withCors(request, Response.json(
      { data: { token, expiresAt: inserted.rows[0].expires_at, expiresInHours: 24 } },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    ));
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    console.error("Nettio bootstrap token issuance failed", {
      name: error instanceof Error ? error.name : "UnknownError"
    });
    return withCors(request, Response.json(
      { error: { message: "The initial setup token could not be issued." } },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    ));
  } finally {
    client.release();
  }
}

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}
