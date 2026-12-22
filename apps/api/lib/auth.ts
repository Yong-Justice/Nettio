import { betterAuth } from "better-auth";
import { twoFactor } from "better-auth/plugins";
import { PostgresDialect } from "kysely";
import { getServerPool } from "@/lib/server-db";

if (!process.env.BETTER_AUTH_SECRET) throw new Error("BETTER_AUTH_SECRET must be configured.");
if (!process.env.BETTER_AUTH_URL) throw new Error("BETTER_AUTH_URL must be configured.");

const trustedOrigins = (process.env.ADMIN_APP_ORIGINS ?? "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);

export const auth = betterAuth({
  appName: "Nettio",
  baseURL: process.env.BETTER_AUTH_URL,
  basePath: "/api/auth",
  secret: process.env.BETTER_AUTH_SECRET,
  database: {
    dialect: new PostgresDialect({ pool: getServerPool() }),
    type: "postgres",
    schemaName: "nettio_auth"
  },
  trustedOrigins,
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "user",
        input: false
      }
    }
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 14,
    maxPasswordLength: 128,
    autoSignIn: true,
    disableSignUp: false
  },
  session: {
    expiresIn: 60 * 60 * 8,
    updateAge: 60 * 15
  },
  advanced: {
    useSecureCookies: true,
    database: {
      generateId: () => crypto.randomUUID()
    },
    defaultCookieAttributes: {
      httpOnly: true,
      secure: true,
      sameSite: "none",
      path: "/"
    }
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 20,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 60, max: 3 },
      "/two-factor/verify-totp": { window: 60, max: 5 },
      "/two-factor/verify-backup-code": { window: 60, max: 5 }
    }
  },
  plugins: [
    twoFactor({
      issuer: "Nettio",
      skipVerificationOnEnable: false,
      backupCodeOptions: { amount: 10, length: 12 },
      accountLockout: { enabled: true, maxFailedAttempts: 5, durationSeconds: 900 }
    })
  ]
});

export type AuthSession = typeof auth.$Infer.Session;
