import { getStaffContext } from "@/lib/staff-security";
import { auditEvent, corsPreflight, getServerPool, jsonError, withCors } from "@/lib/server-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const context = await getStaffContext(request);
  if (!context.ok) return withCors(request, context.response);
  if (!context.staff.twoFactorEnabled) {
    return withCors(request, jsonError("Verify an authenticator code before completing setup.", 428, "TWO_FACTOR_NOT_VERIFIED"));
  }

  await getServerPool().query(
    "update nettio_auth.staff_members set must_enroll_2fa=false,updated_at=now() where auth_user_id=$1",
    [context.staff.userId]
  );
  await auditEvent({
    actorId: context.staff.userId,
    actorRole: context.staff.role,
    action: "staff.two_factor_enrollment.completed",
    resourceType: "staff_member",
    resourceId: context.staff.userId,
    requestId: request.headers.get("x-request-id")
  });
  return withCors(request, Response.json({ data: { complete: true } }));
}

export async function OPTIONS(request: Request) {
  return corsPreflight(request);
}
