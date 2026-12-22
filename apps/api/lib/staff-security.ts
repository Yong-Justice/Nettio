import { auth } from "@/lib/auth";
import { auditEvent, getServerPool, jsonError } from "@/lib/server-db";

export type StaffContext = {
  userId: string;
  email: string;
  name: string;
  role: string;
  twoFactorEnabled: boolean;
  mustEnroll2FA: boolean;
  permissions: string[];
};

export async function getStaffContext(request: Request): Promise<
  | { ok: true; staff: StaffContext }
  | { ok: false; response: Response }
> {
  let session: Awaited<ReturnType<typeof auth.api.getSession>>;
  try { session = await auth.api.getSession({ headers: request.headers }); }
  catch { return { ok: false, response: jsonError("Your session could not be verified.", 401, "SESSION_INVALID") }; }

  if (!session?.user?.id) return { ok: false, response: jsonError("Please sign in to continue.", 401, "AUTH_REQUIRED") };

  const result = await getServerPool().query(
    `select sm.auth_user_id,sm.email,sm.display_name,sm.role,sm.status,sm.must_enroll_2fa,
            coalesce(u."twoFactorEnabled",false) as two_factor_enabled
       from nettio_auth.staff_members sm
       join nettio_auth."user" u on u.id=sm.auth_user_id
      where sm.auth_user_id=$1 limit 1`,
    [session.user.id]
  );
  if (result.rowCount !== 1 || result.rows[0].status !== "active") {
    return { ok: false, response: jsonError("This account does not have active Nettio staff access.", 403, "STAFF_ACCESS_DENIED") };
  }

  const row = result.rows[0];
  const permissions = await getServerPool().query(
    "select permission from nettio_auth.staff_role_permissions where role=$1 order by permission",
    [row.role]
  );
  return {
    ok: true,
    staff: {
      userId: row.auth_user_id, email: row.email, name: row.display_name, role: row.role,
      twoFactorEnabled: row.two_factor_enabled === true, mustEnroll2FA: row.must_enroll_2fa === true,
      permissions: permissions.rows.map((v: { permission: string }) => v.permission)
    }
  };
}

export async function requireStaff(request: Request, permission?: string): Promise<
  | { ok: true; staff: StaffContext }
  | { ok: false; response: Response }
> {
  const context = await getStaffContext(request);
  if (!context.ok) return context;
  if (!context.staff.twoFactorEnabled || context.staff.mustEnroll2FA) {
    return { ok: false, response: jsonError("Set up authenticator-app two-factor security before using the operations console.", 428, "TWO_FACTOR_SETUP_REQUIRED") };
  }
  if (permission && !context.staff.permissions.includes(permission)) {
    await auditEvent({
      actorId: context.staff.userId, actorRole: context.staff.role, action: "permission.denied",
      resourceType: permission, outcome: "denied", requestId: request.headers.get("x-request-id")
    }).catch(() => undefined);
    return { ok: false, response: jsonError("You do not have permission to perform this action.", 403, "PERMISSION_DENIED") };
  }
  return context;
}
