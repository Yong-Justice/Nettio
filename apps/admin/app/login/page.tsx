"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { apiRequest, NettioApiError } from "@/lib/api-client";
import { AuthMessage, AuthShell } from "@/components/auth-shell";

type StaffResponse = {
  data: { staff: { twoFactorEnabled: boolean; mustEnroll2FA: boolean } };
};

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await authClient.signIn.email({ email: email.trim().toLowerCase(), password });
      if (result.error) throw new Error(result.error.message ?? "Sign-in failed.");
      if ((result.data as { twoFactorRedirect?: boolean } | undefined)?.twoFactorRedirect) {
        router.replace("/verify-two-factor");
        return;
      }
      const staff = await apiRequest<StaffResponse>("/api/v1/admin/me");
      if (!staff.data.staff.twoFactorEnabled || staff.data.staff.mustEnroll2FA) {
        router.replace("/security/two-factor");
      } else {
        router.replace("/");
      }
    } catch (cause) {
      const message = cause instanceof NettioApiError ? cause.message : cause instanceof Error ? cause.message : "Unable to sign in.";
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      eyebrow="STAFF SIGN-IN"
      title="Good to see you."
      subtitle="Sign in to manage Nettio's services, partners and day-to-day operations."
      footer="For authorised staff and platform administrators"
    >
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-form-heading">
          <span>Account access</span>
          <small>Use your Nettio staff credentials</small>
        </div>
        {error && <AuthMessage>{error}</AuthMessage>}
        <label className="field-label" htmlFor="email">Work email</label>
        <input id="email" name="email" type="email" autoComplete="username" required value={email}
          onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" className="auth-input" />
        <label className="field-label" htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required value={password}
          onChange={(event) => setPassword(event.target.value)} placeholder="Your password" className="auth-input" />
        <button className="auth-submit" type="submit" disabled={busy}>
          {busy ? "Checking credentials…" : "Sign in"}
          <span aria-hidden="true">→</span>
        </button>
        <p className="auth-hint">Two-factor verification is required for all active staff accounts. Do not share your password or authenticator codes.</p>
      </form>
      <div className="auth-bottom-links">
        <a href="/setup-admin">Initial administrator setup</a>
        <span>·</span>
        <a href="/accept-invite">Accept staff invitation</a>
      </div>
    </AuthShell>
  );
}
