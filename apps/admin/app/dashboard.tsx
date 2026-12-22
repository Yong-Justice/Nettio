"use client";

import { useState } from "react";

type Summary = {
  active_services: number;
  active_areas: number;
  published_prices: number;
};

const nav = [
  { label: "Overview", group: "Workspace", icon: "⌂" },
  { label: "Bookings & dispatch", group: "Operations", icon: "↗" },
  { label: "Partners", group: "Operations", icon: "◉" },
  { label: "Field agents", group: "Operations", icon: "➤" },
  { label: "Waste collection", group: "Services", icon: "♻" },
  { label: "Cleaning & contracts", group: "Services", icon: "✦" },
  { label: "Laundry", group: "Services", icon: "◌" },
  { label: "Equipment rental", group: "Services", icon: "⚒" },
  { label: "Products & suppliers", group: "Commerce", icon: "▣" },
  { label: "Payments & payouts", group: "Finance", icon: "↔" },
  { label: "Customers & support", group: "Workspace", icon: "◎" },
  { label: "Service areas & prices", group: "Workspace", icon: "⌖" }
];

const descriptions: Record<string, string> = {
  "Bookings & dispatch": "The live request queue, partner offers, timeouts, reassignment and service progress.",
  "Partners": "Independent cleaners, laundries, waste operators, rental partners and verified businesses.",
  "Field agents": "Verified pickup and delivery agents, assignments, custody proofs and PIN handovers.",
  "Waste collection": "One-time collection, recurring household plans, commercial routes and disposal evidence.",
  "Cleaning & contracts": "Home, office, specialist, event and institutional cleaning operations.",
  "Laundry": "Item intake, weight checks, condition records, processing, quality control and return delivery.",
  "Equipment rental": "Partner-owned equipment, availability, deposits, inspections and rental reservations.",
  "Products & suppliers": "Nettio retail listings, supplier availability, procurement cost and delivery margin.",
  "Payments & payouts": "Saspay and NotchPay transactions, reconciliation, refunds, commissions and partner settlements.",
  "Customers & support": "Customer records, service issues, complaints, refunds and support follow-up.",
  "Service areas & prices": "Admin-managed service coverage, published rates and area-specific price rules."
};

export default function Dashboard({ summary }: { summary: Summary | null }) {
  const [active, setActive] = useState("Overview");
  const [mobileMenu, setMobileMenu] = useState(false);
  const groups = [...new Set(nav.map((item) => item.group))];

  return (
    <div className="shell">
      <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">N</div>
          <div><strong>nettio</strong><small>OPERATIONS</small></div>
          <button className="close-menu" onClick={() => setMobileMenu(false)}>×</button>
        </div>
        <div className="workspace"><span className="workspace-dot" /> Cameroon operations <span className="chevron">⌄</span></div>
        <nav>
          {groups.map((group) => (
            <section className="nav-group" key={group}>
              <p>{group}</p>
              {nav.filter((item) => item.group === group).map((item) => (
                <button key={item.label} className={active === item.label ? "nav-item active" : "nav-item"}
                  onClick={() => { setActive(item.label); setMobileMenu(false); }}>
                  <span className="nav-icon">{item.icon}</span><span>{item.label}</span>
                  {item.label === "Bookings & dispatch" && <i className="nav-dot" />}
                </button>
              ))}
            </section>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="avatar">NJ</div>
          <div><strong>Nettio workspace</strong><small>Admin access setup pending</small></div>
          <span className="more">···</span>
        </div>
      </aside>

      {mobileMenu && <button className="scrim" aria-label="Close menu" onClick={() => setMobileMenu(false)} />}

      <main className="main">
        <header className="topbar">
          <button className="menu-button" onClick={() => setMobileMenu(true)}>☰</button>
          <div className="crumb">Workspace <span>/</span> <strong>{active}</strong></div>
          <div className="top-actions"><span className="environment"><i /> Preview environment</span><button className="icon-button" aria-label="Notifications">♧</button><div className="avatar top-avatar">NJ</div></div>
        </header>

        <div className="content">
          <div className="page-head">
            <div><p className="eyebrow">NETTIO CONTROL CENTRE</p><h1>{active}</h1><p className="subhead">{active === "Overview" ? "A clear view of the marketplace, partner network and service operations." : descriptions[active]}</p></div>
            <div className="head-tools"><span className="date-chip">◷ &nbsp;Africa / Douala</span><button className="refresh" onClick={() => window.location.reload()}>↻ &nbsp;Refresh</button></div>
          </div>

          <div className={summary ? "connection connected" : "connection"}>
            <span className="connection-light" />
            <div><strong>{summary ? "API connection established" : "API connection not configured"}</strong><small>{summary ? "Showing live, non-sensitive catalogue counters from Nettio API." : "This dashboard is deployed separately. Connect NETTIO_API_URL in its Vercel settings to load live data."}</small></div>
            <span className="connection-tag">{summary ? "LIVE READ" : "SETUP REQUIRED"}</span>
          </div>

          {active === "Overview" ? (
            <>
              <div className="section-title"><div><h2>Marketplace snapshot</h2><p>Published service catalogue and coverage readiness</p></div><span className="period">Current configuration</span></div>
              <div className="metrics">
                <Metric label="Active services" value={summary?.active_services} suffix="catalogue entries" icon="✦" tint="mint" />
                <Metric label="Active service areas" value={summary?.active_areas} suffix="coverage zones" icon="⌖" tint="blue" />
                <Metric label="Published prices" value={summary?.published_prices} suffix="area-specific rates" icon="₣" tint="peach" />
                <Metric label="Production bookings" value="—" suffix="not connected yet" icon="↗" tint="lilac" />
              </div>

              <div className="grid-two">
                <section className="panel">
                  <div className="panel-head"><div><h3>Service divisions</h3><p>Managed from the service catalogue</p></div><span className="panel-icon">▦</span></div>
                  <div className="division-list">
                    <Division name="Home & office cleaning" color="green" text="Residential, commercial and institutional" />
                    <Division name="Specialist & event cleaning" color="coral" text="Deep cleaning, upholstery and event venues" />
                    <Division name="Waste collection" color="amber" text="Household plans, estates and large operators" />
                    <Division name="Laundry & dry cleaning" color="purple" text="Item intake, processing and return delivery" />
                    <Division name="Rental & supplies" color="blue" text="Partner equipment and supplier-sourced products" />
                  </div>
                </section>
                <section className="panel readiness">
                  <div className="panel-head"><div><h3>Launch readiness</h3><p>Core platform setup checklist</p></div><span className="panel-icon">◎</span></div>
                  <Readiness name="Android customer app" state="Prototype uploaded" kind="done" />
                  <Readiness name="API and database read access" state={summary ? "Connected" : "Awaiting URL"} kind={summary ? "done" : "pending"} />
                  <Readiness name="Partner verification and dispatch" state="Schema foundation added" kind="pending" />
                  <Readiness name="Payments and settlement" state="Provider credentials pending" kind="pending" />
                  <Readiness name="Admin sign-in and permissions" state="Must be enabled before live operations" kind="pending" />
                </section>
              </div>

              <section className="panel focus-panel">
                <div className="focus-icon">↗</div><div><h3>Next operational milestone</h3><p>Connect authenticated admin access, then start registering and verifying the first service partners. Dispatch should stay disabled until provider coverage, offer timeouts and fallback rules are tested in a pilot zone.</p></div><span className="milestone">PILOT PREPARATION</span>
              </section>
            </>
          ) : (
            <section className="panel module-panel">
              <div className="module-icon">{nav.find((item) => item.label === active)?.icon}</div>
              <h2>{active}</h2>
              <p>{descriptions[active] ?? "Workspace configuration and operational controls."}</p>
              <div className="module-state"><span /> Module structure planned · live records and write actions remain locked until role-based admin authentication is enabled.</div>
            </section>
          )}
          <footer><span>NETTIO · SERVICES MARKETPLACE</span><span>Admin console preview · XAF · Cameroon</span></footer>
        </div>
      </main>
    </div>
  );
}

function Metric({ label, value, suffix, icon, tint }: { label: string; value?: number | string; suffix: string; icon: string; tint: string }) {
  return <div className="metric-card"><div className={`metric-icon ${tint}`}>{icon}</div><p>{label}</p><strong>{value ?? "—"}</strong><small>{suffix}</small></div>;
}
function Division({ name, text, color }: { name: string; text: string; color: string }) {
  return <div className="division"><span className={`division-dot ${color}`} /><div><strong>{name}</strong><small>{text}</small></div><span className="arrow">›</span></div>;
}
function Readiness({ name, state, kind }: { name: string; state: string; kind: string }) {
  return <div className="readiness-row"><div><strong>{name}</strong><small>{state}</small></div><span className={`status ${kind}`}>{kind === "done" ? "Ready" : "In progress"}</span></div>;
}
