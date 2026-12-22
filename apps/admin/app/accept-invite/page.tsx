"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthMessage, AuthShell } from "@/components/auth-shell";

const API = process.env.NEXT_PUBLIC_NETTIO_API_URL ?? "";
type Invite = { email: string; name: string; role: string; expiresAt: string };

export default function AcceptInvitePage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [invite, setInvite] = useState<Invite | null>(null);
  const [status, setStatus] = useState<"loading" | "valid" | "invalid">("loading");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const current = new URL(window.location.href);
    const value = current.searchParams.get("token") ?? "";
    if (!value) { setStatus("invalid"); return; }
    setToken(value);
    current.searchParams.delete("token");
    window.history.replaceState({}, "", current.pathname + current.search);
    fetch(`${API}/api/v1/admin/invitations/inspect?token=${encodeURIComponent(value)}`, { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload?.error?.message ?? "Invitation is invalid.");
        setInvite(payload.data as Invite);
        setStatus("valid");
      })
      .catch((cause) => {
        setError(cause instanceof Error ? cause.message : "Invitation is invalid.");
        setStatus("invalid");
      });
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !invite) return;
    if (password.length < 14) { setError("Use a password with at least 14 characters."); return; }
    if (password !== confirm) { setError("The passwords do not match."); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch(`${API}/api/auth/sign-up/email`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", "X-Nettio-Access-Token": token },
        body: JSON.stringify({ name: invite.name, email: invite.email, password })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload?.error?.message ?? "Unable to accept this invitation.");
      router.replace("/security/two-factor");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to accept this invitation.");
    } finally { setBusy(false); }
  }

  return (
    <AuthShell
      eyebrow="STAFF INVITATION"
      title="Join Nettio operations."
      subtitle="This invitation is tied to a specific work email and expires after 48 hours. Set a strong password, then configure your authenticator."
      footer="Invitation links are single-use"
    >
      {status === "loading" && <AuthMessage kind="info">Checking invitation…</AuthMessage>}
      {status === "invalid" && <AuthMessage>{error || "This invitation is invalid or expired."}</AuthMessage>}
      {status === "valid" && invite && (
        <>
          <div className="invite-summary">
            <span>Invited account</span><strong>{invite.name}</strong><small>{invite.email}</small><em>{invite.role.replace(/_/g, " ")}</em>
          </div>
          <form className="auth-form" onSubmit={submit}>
            {error && <AuthMessage>{error}</AuthMessage>}
            <label className="field-label" htmlFor="invite-password">Create password</label>
            <input id="invite-password" className="auth-input" type="password" autoComplete="new-password" minLength={14} maxLength={128} required value={password} onChange={(e) => setPassword(e.target.value)} />
            <label className="field-label" htmlFor="invite-confirm">Confirm password</label>
            <input id="invite-confirm" className="auth-input" type="password" autoComplete="new-password" minLength={14} maxLength={128} required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            <button className="auth-submit" type="submit" disabled={busy}>{busy ? "Creating staff account…" : "Accept invitation"} <span>→</span></button>
          </form>
        </>
      )}
    </AuthShell>
  );
}
