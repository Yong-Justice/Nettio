import { requirePartner } from "@/lib/partner-security";
import { verifyPartnerDocumentUploadToken } from "@/lib/document-upload-token";
import { deletePrivateObject, inspectPrivateObject } from "@/lib/private-storage";
import { corsPreflight, getServerPool, jsonError, withCors } from "@/lib/server-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const context = await requirePartner(request);
  if (!context.ok) return withCors(request, context.response);
  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return withCors(request, jsonError("Invalid document completion request.", 400, "INVALID_PAYLOAD")); }

  const token = verifyPartnerDocumentUploadToken(String(body.upload_token ?? ""));
  if (!token || token.partnerId !== context.partner.partner.id ||
      !token.storageKey.startsWith("partners/" + context.partner.partner.id + "/")) {
    return withCors(request, jsonError("This upload token is invalid, expired or belongs to another partner.", 403, "UPLOAD_TOKEN_INVALID"));
  }

  try {
    const object = await inspectPrivateObject(token.storageKey);
    if (Number(object.ContentLength) !== token.size || object.ContentType !== token.mimeType) {
      await deletePrivateObject(token.storageKey).catch(() => undefined);
      return withCors(request, jsonError("The uploaded file does not match the declared size or file type.", 400, "UPLOADED_FILE_MISMATCH"));
    }

    const result = await getServerPool().query(
      `insert into public.partner_documents
        (partner_id,document_type,storage_key,original_filename,mime_type,file_size_bytes,review_status)
       values($1,$2,$3,$4,$5,$6,'pending_review')
       on conflict(storage_key) do nothing
       returning id,partner_id,document_type,original_filename,mime_type,file_size_bytes,review_status,created_at`,
      [token.partnerId, token.documentType, token.storageKey, token.filename, token.mimeType, token.size]
    );
    if (result.rowCount === 1) {
      return withCors(request, Response.json({
        data: result.rows[0],
        notice: "Document uploaded successfully and submitted for Nettio staff review."
      }, { status: 201 }));
    }
    const existing = await getServerPool().query(
      `select id,partner_id,document_type,original_filename,mime_type,file_size_bytes,review_status,created_at
         from public.partner_documents where partner_id=$1 and storage_key=$2 limit 1`,
      [token.partnerId, token.storageKey]
    );
    if (existing.rowCount === 1) {
      return withCors(request, Response.json({
        data: existing.rows[0],
        meta: { idempotentReplay: true },
        notice: "This document was already submitted for review."
      }));
    }
    throw new Error("Document registration conflict.");
  } catch {
    return withCors(request, jsonError("The uploaded file could not be verified or recorded. Please try again.", 503, "DOCUMENT_CONFIRMATION_FAILED"));
  }
}

export async function OPTIONS(request: Request) { return corsPreflight(request); }
