import { betterAuth } from "better-auth";
import { admin, twoFactor } from "better-auth/plugins";
import { PostgresDialect } from "kysely";
import { Pool } from "pg";

if (!process.env.DATABASE_SERVER_URL) throw new Error("DATABASE_SERVER_URL must be configured.");
if (!process.env.BETTER_AUTH_SECRET) throw new Error("BETTER_AUTH_SECRET must be configured.");
if (!process.env.BETTER_AUTH_URL) throw new Error("BETTER_AUTH_URL must be configured.");

const pool = new Pool({
  connectionString: process.env.DATABASE_SERVER_URL,
  max: 5,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 8_000,
  ssl: { rejectUnauthorized: true },
  application_name: "nettio-better-auth"
});

const trustedOrigins = (process.env.ADMIN_APP_ORIGINS ?? "").split(",").map((v) => v.trim()).filter(Boolean);

export const auth = betterAuth({
  appName: "Nettio",
  baseURL: process.env.BETTER_AUTH_URL,
  basePath: "/api/auth",
  secret: process.env.BETTER_AUTH_SECRET,
  database: {
    dialect: new PostgresDialect({ pool }),
    type: "postgres",
    schemaName: "nettio_auth"
  },
  trustedOrigins,
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 12,
    maxPasswordLength: 128,
    autoSignIn: true,
    disableSignUp: false
  },
  advanced: {
    useSecureCookies: true,
    defaultCookieAttributes: { httpOnly: true, secure: true, sameSite: "lax", path: "/" }
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 30,
    storage: "database",
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 3 },
      "/two-factor/verify-totp": { window: 60, max: 5 },
      "/two-factor/verify-backup-code": { window: 60, max: 5 }
    }
  },
  plugins: [
    admin({ defaultRole: "user", adminRoles: ["admin"], impersonationSessionDuration: 300 }),
    twoFactor({ issuer: "Nettio", skipVerificationOnEnable: false, backupCodeOptions: { amount: 10, length: 12 } })
  ]
});

export type AuthSession = typeof auth.$Infer.Session;
