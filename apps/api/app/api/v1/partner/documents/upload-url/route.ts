import { randomUUID } from "node:crypto";
import { requirePartner } from "@/lib/partner-security";
import { createPrivateUploadUrl } from "@/lib/private-storage";
import { createPartnerDocumentUploadToken } from "@/lib/document-upload-token";
import { corsPreflight, jsonError, withCors } from "@/lib/server-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const documentTypes = new Set([
  "national_id", "business_registration", "tax_document", "niu","ni u", "insurance",
  "waste_authorisation", "disposal_agreement", "equipment_proof", "other"
]);
const mimeExtensions: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp"
};
function safeFilename(value: string): string {
  return value.normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "document";
}

export async function POST(request: Request) {
  const context = await requirePartner(request);
  if (!context.ok) return withCors(request, context.response);
  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return withCors(request, jsonError("Invalid document upload request.", 400, "INVALID_PAYLOAD")); }

  const documentType = String(body.document_type ?? "");
  const filename = safeFilename(String(body.filename ?? ""));
  const mimeType = String(body.mime_type ?? "").toLowerCase();
  const size = Number(body.file_size_bytes);
  if (!documentTypes.has(documentType) || !filename || filename.length > 120 ||
      !mimeExtensions[mimeType] || !Number.isSafeInteger(size) || size < 1 || size > 10 * 1024 * 1024) {
    return withCors(request, jsonError(
      "Choose a supported document type and a PDF/JPEG/PNG/WebP file up to 10 MB.",
      400, "INVALID_DOCUMENT"
    ));
  }

  const storageKey = "partners/" + context.partner.partner.id + "/" + randomUUID() + "." + mimeExtensions[mimeType];
  try {
    const uploadUrl = await createPrivateUploadUrl({ key: storageKey, mimeType, size, expiresIn: 300 });
    const token = createPartnerDocumentUploadToken({
      partnerId: context.partner.partner.id,
      storageKey,
      documentType,
      filename,
      mimeType,
      size,
      expiresAt: Math.floor(Date.now() / 1000) + 900
    });
    return withCors(request, Response.json({
      data: { upload_url: uploadUrl, upload_token: token, method: "PUT", headers: { "Content-Type": mimeType }, expires_in: 300 },
      notice: "Upload the file to the signed URL, then call the completion endpoint. The document is not submitted for review until Nettio verifies the uploaded object."
    }, { status: 201 }));
  } catch {
    return withCors(request, jsonError("Private document storage is temporarily unavailable.", 503, "DOCUMENT_STORAGE_UNAVAILABLE"));
  }
}

export async function OPTIONS(request: Request) { return corsPreflight(request); }
