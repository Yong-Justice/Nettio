import { neon } from "@neondatabase/serverless";

export function getDatabase() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return null;
  return neon(connectionString);
}

export function apiError(message: string, status = 500) {
  return Response.json(
    { error: { message }, requestId: crypto.randomUUID() },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}
