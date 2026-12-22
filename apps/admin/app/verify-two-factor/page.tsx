"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { AuthMessage, AuthShell } from "@/components/auth-shell";

export default function VerifyTwoFactorPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [backup, setBackup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = backup
        ? await authClient.twoFactor.verifyBackupCode({ code: code.trim(), trustDevice: false, disableSession: false })
        : await authClient.twoFactor.verifyTotp({ code: code.trim().replace(/\s/g, ""), trustDevice: false });
      if (result.error) throw new Error(result.error.message ?? "The verification code was not accepted.");
      router.replace("/");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The verification code was not accepted.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      eyebrow="ACCOUNT PROTECTION"
      title="Verify it's you."
      subtitle="Enter the current code from your authenticator app. Nettio does not remember trusted devices, so this check is repeated at sign-in."
      footer="Never share a one-time code with anyone"
    >
      <form className="auth-form" onSubmit={submit}>
        <div className="auth-form-heading">
          <span>{backup ? "Recovery code" : "Authenticator code"}</span>
          <small>{backup ? "Each recovery code works once." : "Usually a six-digit code that refreshes every 30 seconds."}</small>
        </div>
        {error && <AuthMessage>{error}</AuthMessage>}
        <label className="field-label" htmlFor="verification-code">{backup ? "Recovery code" : "Six-digit code"}</label>
        <input id="verification-code" className="auth-input code-input" inputMode="numeric" autoComplete="one-time-code"
          required value={code} onChange={(event) => setCode(event.target.value)} placeholder={backup ? "Enter a recovery code" : "000000"} />
        <button className="auth-submit" type="submit" disabled={busy || !code.trim()}>
          {busy ? "Verifying…" : "Verify and continue"} <span aria-hidden="true">→</span>
        </button>
        <button className="text-action" type="button" onClick={() => { setBackup(!backup); setCode(""); setError(""); }}>
          {backup ? "Use authenticator app instead" : "Use a recovery code instead"}
        </button>
      </form>
      <div className="auth-bottom-links"><a href="/login">Return to sign-in</a></div>
    </AuthShell>
  );
}
