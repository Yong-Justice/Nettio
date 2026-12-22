import { requirePartner } from "@/lib/partner-security";
import { corsPreflight, getServerPool, withCors } from "@/lib/server-db";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const context = await requirePartner(request);
  if (!context.ok) return withCors(request, context.response);
  const result = await getServerPool().query(
    `select id,document_type,original_filename,mime_type,file_size_bytes,review_status,expires_at,reviewer_note,reviewed_at,created_at
       from public.partner_documents
      where partner_id=$1
      order by created_at desc limit 100`,
    [context.partner.partner.id]
  );
  return withCors(request, Response.json({ data: result.rows }));
}

export async function OPTIONS(request: Request) { return corsPreflight(request); }
