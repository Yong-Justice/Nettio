import { createHmac, timingSafeEqual } from "node:crypto";

export type PartnerDocumentUpload = {
  partnerId: string;
  storageKey: string;
  documentType: string;
  filename: string;
  mimeType: string;
  size: number;
  expiresAt: number;
};

function signingKey(): Buffer {
  const secret = process.env.CUSTOMER_TOKEN_SECRET;
  if (!secret || secret.length < 32) throw new Error("Document upload signing is not configured.");
  return createHmac("sha256", secret).update("nettio-partner-document-upload-v1").digest();
}

export function createPartnerDocumentUploadToken(input: PartnerDocumentUpload): string {
  const payload = Buffer.from(JSON.stringify(input)).toString("base64url");
  const signature = createHmac("sha256", signingKey()).update(payload).digest("base64url");
  return payload + "." + signature;
}

export function verifyPartnerDocumentUploadToken(token: string): PartnerDocumentUpload | null {
  try {
    if (token.length > 4096) return null;
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const expected = createHmac("sha256", signingKey()).update(parts[0]).digest();
    const actual = Buffer.from(parts[1], "base64url");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    const value = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as PartnerDocumentUpload;
    if (!value || typeof value.partnerId !== "string" || typeof value.storageKey !== "string" ||
        typeof value.documentType !== "string" || typeof value.filename !== "string" ||
        typeof value.mimeType !== "string" || !Number.isSafeInteger(value.size) ||
        !Number.isSafeInteger(value.expiresAt) || value.expiresAt <= Math.floor(Date.now() / 1000)) return null;
    return value;
  } catch {
    return null;
  }
}
