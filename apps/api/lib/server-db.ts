import { Pool } from "pg";

declare global {
  // Reuse one small pool across warm Vercel function instances.
  // eslint-disable-next-line no-var
  var nettioServerPool: Pool | undefined;
}

export function getServerPool(): Pool {
  if (!process.env.DATABASE_SERVER_URL) throw new Error("DATABASE_SERVER_URL is not configured.");
  if (!globalThis.nettioServerPool) {
    globalThis.nettioServerPool = new Pool({
      connectionString: process.env.DATABASE_SERVER_URL,
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 8_000,
      ssl: { rejectUnauthorized: true },
      application_name: "nettio-api"
    });
    globalThis.nettioServerPool.on("error", (error) => {
      console.error("Nettio database pool error", { name: error.name });
    });
  }
  return globalThis.nettioServerPool;
}

export function jsonError(message: string, status = 500, code = "REQUEST_FAILED") {
  return Response.json(
    { error: { message, code }, requestId: crypto.randomUUID() },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

export function allowedOrigins(): Set<string> {
  return new Set([
    ...(process.env.ADMIN_APP_ORIGINS ?? "").split(","),
    ...(process.env.CUSTOMER_APP_ORIGINS ?? "").split(",")
  ].map((v) => v.trim()).filter(Boolean));
}

export function withCors(request: Request, response: Response): Response {
  const origin = request.headers.get("origin");
  const headers = new Headers(response.headers);
  if (origin && allowedOrigins().has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type,Authorization,X-Requested-With,X-Nettio-Access-Token,Idempotency-Key");
    headers.set("Access-Control-Max-Age", "600");
    headers.append("Vary", "Origin");
  }
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export function corsPreflight(request: Request): Response {
  const origin = request.headers.get("origin");
  const headers = new Headers();
  if (origin && allowedOrigins().has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Credentials", "true");
    headers.set("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type,Authorization,X-Requested-With,X-Nettio-Access-Token");
    headers.set("Access-Control-Max-Age", "600");
    headers.append("Vary", "Origin");
  }
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(null, { status: 204, headers });
}

export async function auditEvent(input: {
  actorId?: string | null;
  actorRole?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  outcome?: "success" | "denied" | "failure";
  requestId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  await getServerPool().query(
    `insert into nettio_auth.staff_audit_events
      (actor_auth_user_id, actor_role, action, resource_type, resource_id, outcome, request_id, metadata)
     values ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
    [input.actorId ?? null, input.actorRole ?? null, input.action, input.resourceType,
      input.resourceId ?? null, input.outcome ?? "success", input.requestId ?? null,
      JSON.stringify(input.metadata ?? {})]
  );
}
