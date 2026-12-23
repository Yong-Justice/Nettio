"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthMessage, AuthShell } from "@/components/auth-shell";

type Status = { data?: { setupRequired?: boolean; setupCompleted?: boolean } };

export default function SetupAdminPage() {
  const router = useRouter();
  const [status, setStatus] = useState<"checking" | "ready" | "not-issued" | "completed" | "unavailable">("checking");
  const [token, setToken] = useState("");
  const [issuerSecret, setIssuerSecret] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function checkSetupStatus() {
    setStatus("checking");
    setError("");
    try {
      const response = await fetch("/api/v1/admin/bootstrap/status", {
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" }
      });
      const value = await response.json().catch(() => ({})) as Status;
      if (!response.ok) {
        setStatus("unavailable");
        return;
      }
      if (value.data?.setupCompleted) setStatus("completed");
      else setStatus(value.data?.setupRequired ? "ready" : "not-issued");
    } catch {
      setStatus("unavailable");
    }
  }

  useEffect(() => {
    void checkSetupStatus();
  }, []);

  async function issueSetupToken() {
    if (busy) return;
    setError("");
    if (issuerSecret.trim().length < 32) {
      setError("Enter the platform bootstrap issuer key.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/v1/admin/bootstrap/issue", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Nettio-Bootstrap-Issuer": issuerSecret.trim()
        },
        body: "{}",
        cache: "no-store"
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body?.error?.message ?? "The setup token could not be issued.");
      const issuedToken = body?.data?.token;
      if (typeof issuedToken !== "string" || issuedToken.length < 32) {
        throw new Error("The setup service returned an invalid token.");
      }
      setToken(issuedToken);
      setIssuerSecret("");
      setStatus("ready");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The setup token could not be issued.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (password.length < 14) { setError("Use a password with at least 14 characters."); return; }
    if (password !== confirm) { setError("The passwords do not match."); return; }
    setBusy(true);
    try {
      const response = await fetch(`${API}/api/auth/sign-up/email`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-Nettio-Access-Token": token.trim() },
        body: JSON.stringify({ name: name.trim(), email: email.trim().toLowerCase(), password })
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body?.error?.message ?? "Initial administrator setup failed.");
      router.replace("/security/two-factor");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Initial administrator setup failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      eyebrow="FIRST ADMINISTRATOR"
      title="Secure the control room."
      subtitle="This one-time setup creates Nettio's first super administrator. There is no default password and this page does not allow open registration."
      footer="The setup link is single-use and expires"
    >
      {status === "checking" && <AuthMessage kind="info">Checking whether initial setup has been issued…</AuthMessage>}
      {status === "unavailable" && <>
        <AuthMessage>The setup service could not verify the administrator database. Check your connection and try again.</AuthMessage>
        <button className="text-action" type="button" onClick={() => void checkSetupStatus()}>Check setup status again</button>
      </>}
      {status === "completed" && <>
        <AuthMessage kind="success">Initial administrator setup has already been completed.</AuthMessage>
        <a className="auth-submit as-link" href="/login">Go to staff sign-in <span>→</span></a>
      </>}
      {status === "not-issued" && <>
        <AuthMessage kind="info">Initial access has not been issued. Enter the private platform issuer key to generate a single-use setup token. This key is never stored in the browser or database.</AuthMessage>
        {error && <AuthMessage>{error}</AuthMessage>}
        <form className="auth-form" onSubmit={(event) => { event.preventDefault(); void issueSetupToken(); }}>
          <label className="field-label" htmlFor="bootstrap-issuer">Platform issuer key</label>
          <input id="bootstrap-issuer" className="auth-input" type="password" autoComplete="off" required minLength={32} value={issuerSecret} onChange={(event) => setIssuerSecret(event.target.value)} />
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Issuing one-time token…" : "Issue first-admin setup token"} <span>→</span></button>
        </form>
        <a className="text-action" href="/login">Return to sign-in</a>
      </>}
      {status === "ready" && (
        <form className="auth-form" onSubmit={submit}>
          <div className="auth-form-heading"><span>Initial account details</span><small>All fields are required</small></div>
          {error && <AuthMessage>{error}</AuthMessage>}
          <label className="field-label" htmlFor="bootstrap-token">One-time setup token</label>
          <input id="bootstrap-token" className="auth-input" type="password" autoComplete="off" required value={token} onChange={(e) => setToken(e.target.value)} />
          <label className="field-label" htmlFor="bootstrap-name">Full name</label>
          <input id="bootstrap-name" className="auth-input" required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
          <label className="field-label" htmlFor="bootstrap-email">Work email</label>
          <input id="bootstrap-email" className="auth-input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <label className="field-label" htmlFor="bootstrap-password">Create password</label>
          <input id="bootstrap-password" className="auth-input" type="password" autoComplete="new-password" minLength={14} maxLength={128} required value={password} onChange={(e) => setPassword(e.target.value)} />
          <label className="field-label" htmlFor="bootstrap-confirm">Confirm password</label>
          <input id="bootstrap-confirm" className="auth-input" type="password" autoComplete="new-password" minLength={14} maxLength={128} required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Creating secure account…" : "Create first administrator"} <span>→</span></button>
          <p className="auth-hint">After account creation, you must register an authenticator app and save your recovery codes before accessing the admin workspace.</p>
        </form>
      )}
    </AuthShell>
  );
}
