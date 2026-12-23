import type { ReactNode } from "react";

export function AuthShell({
  eyebrow,
  title,
  subtitle,
  children,
  footer
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="auth-page">
      <div className="auth-topline">
        <div className="auth-brand" aria-label="Nettio staff access">
          <span className="auth-brand-mark">n</span>
          <span>nettio</span>
          <small>OPERATIONS</small>
        </div>
        <span className="auth-region">Cameroon · XAF</span>
      </div>
      <section className="auth-frame">
        <div className="auth-context">
          <p className="auth-overline">{eyebrow}</p>
          <h1>{title}</h1>
          <p className="auth-description">{subtitle}</p>
          <div className="auth-trust">
            <span className="auth-trust-dot" />
            <span>Protected Nettio staff workspace</span>
          </div>
        </div>
        <div className="auth-form-panel">{children}</div>
      </section>
      <footer className="auth-footer">
        <span>NETTIO · SERVICES MARKETPLACE</span>
        <span>{footer ?? "Staff access only"}</span>
      </footer>
    </main>
  );
}

export function AuthMessage({ kind = "error", children }: { kind?: "error" | "success" | "info"; children: ReactNode }) {
  return <div className={`auth-message ${kind}`} role="status">{children}</div>;
}
