"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { apiRequest, NettioApiError } from "@/lib/api-client";
import { AuthMessage, AuthShell } from "@/components/auth-shell";

type MeResponse = { data: { staff: { twoFactorEnabled: boolean; mustEnroll2FA: boolean } } };
type SetupResult = { totpURI?: string; backupCodes?: string[]; method?: string };

export default function TwoFactorSetupPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [setup, setSetup] = useState<SetupResult | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [complete, setComplete] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<MeResponse>("/api/v1/admin/me")
      .then((result) => {
        if (!active) return;
        if (result.data.staff.twoFactorEnabled && !result.data.staff.mustEnroll2FA) {
          router.replace("/");
        } else if (result.data.staff.twoFactorEnabled) {
          setComplete(true);
        }
      })
      .catch((cause) => {
        if (!active) return;
        if (cause instanceof NettioApiError && cause.status === 401) router.replace("/login");
        else setError(cause instanceof Error ? cause.message : "Unable to check your account.");
      });
    return () => { active = false; };
  }, [router]);

  async function startSetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const result = await authClient.twoFactor.enable({ password, method: "totp", issuer: "Nettio" });
      if (result.error) throw new Error(result.error.message ?? "Unable to start authenticator setup.");
      setSetup(result.data as SetupResult);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to start authenticator setup.");
    } finally { setBusy(false); }
  }

  async function verifySetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const verified = await authClient.twoFactor.verifyTotp({ code: code.trim().replace(/\s/g, ""), trustDevice: false });
      if (verified.error) throw new Error(verified.error.message ?? "The authenticator code was not accepted.");
      await apiRequest("/api/v1/admin/security/complete-enrollment", { method: "POST" });
      setComplete(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The authenticator code was not accepted.");
    } finally { setBusy(false); }
  }

  async function finish() {
    router.replace("/");
  }

  return (
    <AuthShell
      eyebrow="REQUIRED SECURITY STEP"
      title="Set up your authenticator."
      subtitle="Every Nettio staff account must have a second factor. Use an authenticator app, verify the first code, then store the recovery codes somewhere safe."
      footer="Nettio will not trust this device or skip the second factor next time"
    >
      {error && <AuthMessage>{error}</AuthMessage>}
      {complete && (
        <>
          <AuthMessage kind="success">Two-factor authentication is enabled and verified for this account.</AuthMessage>
          <button className="auth-submit" type="button" onClick={finish}>Continue to Nettio Admin <span>→</span></button>
        </>
      )}
      {!complete && !setup && (
        <form className="auth-form" onSubmit={startSetup}>
          <div className="auth-form-heading"><span>Confirm your password</span><small>Re-enter it to begin authenticator enrollment.</small></div>
          <label className="field-label" htmlFor="totp-password">Current password</label>
          <input id="totp-password" className="auth-input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Preparing authenticator…" : "Set up authenticator"} <span>→</span></button>
          <p className="auth-hint">You can use Google Authenticator, Microsoft Authenticator, 1Password or another TOTP-compatible app.</p>
        </form>
      )}
      {!complete && setup && (
        <div className="auth-form">
          <div className="auth-form-heading"><span>1 · Add Nettio to your authenticator</span><small>Use the secure setup URI or enter the secret key manually in your authenticator app.</small></div>
          <div className="totp-secret-panel">
            <span>Authenticator setup URI</span>
            <code>{setup.totpURI}</code>
            <button className="text-action" type="button" onClick={() => setup.totpURI && navigator.clipboard.writeText(setup.totpURI)}>Copy setup URI</button>
          </div>
          {setup.backupCodes?.length ? (
            <div className="backup-panel">
              <strong>2 · Save your recovery codes</strong>
              <p>Each code can only be used once. Keep them in a password manager or another secure place. They will not be shown again after you leave this step.</p>
              <div className="backup-codes">{setup.backupCodes.map((value) => <code key={value}>{value}</code>)}</div>
              <button className="text-action" type="button" onClick={() => navigator.clipboard.writeText(setup.backupCodes?.join("\n") ?? "")}>Copy recovery codes</button>
            </div>
          ) : null}
          <form onSubmit={verifySetup} className="auth-form">
            <div className="auth-form-heading"><span>3 · Verify authenticator</span><small>Enter the current six-digit code to activate the second factor.</small></div>
            <label className="field-label" htmlFor="enrolment-code">Authenticator code</label>
            <input id="enrolment-code" className="auth-input code-input" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="000000" />
            <button className="auth-submit" type="submit" disabled={busy || code.trim().length < 6}>{busy ? "Verifying…" : "Verify and finish setup"} <span>→</span></button>
          </form>
        </div>
      )}
    </AuthShell>
  );
}
