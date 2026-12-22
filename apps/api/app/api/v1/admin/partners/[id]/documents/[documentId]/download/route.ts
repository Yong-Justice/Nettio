import { requireStaff } from "@/lib/staff-security";
import { createPrivateDownloadUrl } from "@/lib/private-storage";
import { auditEvent, corsPreflight, getServerPool, jsonError, withCors } from "@/lib/server-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string; documentId: string }> }) {
  const context = await requireStaff(request, "partners.verify");
  if (!context.ok) return withCors(request, context.response);
  const { id, documentId } = await params;
  const result = await getServerPool().query(
    `select id,storage_key,original_filename,mime_type,file_size_bytes,review_status
       from public.partner_documents
      where id=$1 and partner_id=$2 limit 1`,
    [documentId, id]
  );
  if (result.rowCount !== 1) return withCors(request, jsonError("Partner document was not found.", 404, "DOCUMENT_NOT_FOUND"));
  try {
    const url = await createPrivateDownloadUrl(result.rows[0].storage_key, 120);
    await auditEvent({
      actorId: context.staff.userId,
      actorRole: context.staff.role,
      action: "partner.document.accessed",
      resourceType: "partner_document",
      resourceId: documentId,
      requestId: request.headers.get("x-request-id"),
      metadata: { partner_id: id }
    });
    return withCors(request, Response.json({
      data: {
        url,
        filename: result.rows[0].original_filename,
        mime_type: result.rows[0].mime_type,
        file_size_bytes: result.rows[0].file_size_bytes,
        review_status: result.rows[0].review_status,
        expires_in: 120
      }
    }));
  } catch {
    return withCors(request, jsonError("Private document could not be opened. The object may be missing.", 503, "DOCUMENT_READ_UNAVAILABLE"));
  }
}

export async function OPTIONS(request: Request) { return corsPreflight(request); }
