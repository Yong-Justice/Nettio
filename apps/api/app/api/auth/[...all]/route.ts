import { createHash } from "node:crypto";
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import { corsPreflight, getServerPool, jsonError, withCors } from "@/lib/server-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const handlers = toNextJsHandler(auth);

async function tokenGatedSignUp(request: Request): Promise<Response> {
  const token = request.headers.get("x-nettio-access-token")?.trim() ?? "";
  if (token.length < 32 || token.length > 256) {
    return withCors(request, jsonError("Registration is invitation-only.", 403, "INVITE_REQUIRED"));
  }

  let body: { email?: string; name?: string };
  try { body = await request.clone().json(); }
  catch { return withCors(request, jsonError("Invalid registration payload.", 400, "INVALID_PAYLOAD")); }

  const email = String(body.email ?? "").trim().toLowerCase();
  const name = String(body.name ?? "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || name.length < 2 || name.length > 120) {
    return withCors(request, jsonError("Enter a valid name and email address.", 400, "INVALID_PROFILE"));
  }

  const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
  const client = await getServerPool().connect();
  let createdAuthUserId: string | null = null;
  try {
    await client.query("begin");
    const result = await client.query(
      `select id,purpose,email,display_name,role
         from nettio_auth.staff_access_tokens
        where token_hash=$1 and status='active' and expires_at>now()
        for update`,
      [tokenHash]
    );

    if (result.rowCount !== 1) {
      await client.query("rollback");
      return withCors(request, jsonError("This access link is invalid, expired or already used.", 403, "ACCESS_LINK_INVALID"));
    }

    const access = result.rows[0];
    if (access.purpose === "invite" && String(access.email).toLowerCase() !== email) {
      await client.query("rollback");
      return withCors(request, jsonError("This invitation was issued to a different email address.", 403, "INVITE_EMAIL_MISMATCH"));
    }

    if (access.purpose === "bootstrap") {
      const active = await client.query(
        "select count(*)::int as count from nettio_auth.staff_members where role='super_admin' and status='active'"
      );
      if (active.rows[0].count > 0) {
        await client.query("rollback");
        return withCors(request, jsonError("Initial administrator setup has already been completed.", 409, "BOOTSTRAP_CLOSED"));
      }
    }

    // The token row remains locked while Better Auth creates the account.
    // Only this route can create the first admin or consume a staff invitation.
    const response = await handlers.POST(request);
    if (!response.ok) {
      await client.query("rollback");
      return withCors(request, response);
    }

    const created = await client.query(
      'select id from nettio_auth."user" where lower(email)=$1 limit 1',
      [email]
    );
    if (created.rowCount !== 1) {
      await client.query("rollback");
      return withCors(request, jsonError("The account could not be linked to this access link.", 500, "STAFF_LINK_FAILED"));
    }

    const userId = created.rows[0].id as string;
    createdAuthUserId = userId;
    const staffRole = access.purpose === "bootstrap" ? "super_admin" : access.role;
    await client.query(
      'update nettio_auth."user" set "emailVerified"=true, role=$2 where id=$1',
      [userId, staffRole]
    );
    await client.query(
      `insert into nettio_auth.staff_members
        (auth_user_id,email,display_name,role,status,must_enroll_2fa,created_by)
       values($1,$2,$3,$4,'active',true,$5)`,
      [userId, email, access.display_name || name, staffRole,
        access.purpose === "bootstrap" ? "bootstrap" : null]
    );
    await client.query(
      "update nettio_auth.staff_access_tokens set status='used',used_at=now() where id=$1 and status='active'",
      [access.id]
    );
    await client.query(
      `insert into nettio_auth.staff_audit_events
        (actor_auth_user_id,actor_role,action,resource_type,resource_id,metadata)
       values($1,$2,$3,'staff_member',$1,$4::jsonb)`,
      [userId, staffRole, access.purpose === "bootstrap" ? "bootstrap.completed" : "staff.invitation.accepted",
        JSON.stringify({ email })]
    );
    await client.query("commit");
    return withCors(request, response);
  } catch {
    await client.query("rollback").catch(() => undefined);
    // Better Auth writes through its own pooled connection. If linking the newly
    // created identity to the locked invitation fails, compensate by removing
    // only that identity when it has no staff membership.
    if (createdAuthUserId) {
      await getServerPool().query(
        `delete from nettio_auth."user" u
          where u.id=$1
            and not exists (
              select 1 from nettio_auth.staff_members sm
               where sm.auth_user_id=u.id
            )`,
        [createdAuthUserId]
      ).catch(() => undefined);
    }
    return withCors(request, jsonError("Account registration could not be completed. The access link was not consumed.", 500, "REGISTRATION_FAILED"));
  } finally {
    client.release();
  }
}

export async function GET(request: Request) {
  return withCors(request, await handlers.GET(request));
}
export async function POST(request: Request) {
  if (new URL(request.url).pathname.endsWith("/sign-up/email")) {
    return tokenGatedSignUp(request);
  }
  return withCors(request, await handlers.POST(request));
}
export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}
