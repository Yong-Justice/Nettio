import Dashboard from "./dashboard";

type Summary = {
  active_services: number;
  active_areas: number;
  published_prices: number;
};

async function loadSummary(): Promise<Summary | null> {
  const base = process.env.NETTIO_API_URL?.replace(/\/$/, "");
  if (!base) return null;

  try {
    const response = await fetch(`${base}/api/v1/overview`, { cache: "no-store" });
    if (!response.ok) return null;
    const payload = await response.json();
    return payload.data as Summary;
  } catch {
    return null;
  }
}

export const dynamic = "force-dynamic";

export default async function Page() {
  const summary = await loadSummary();
  return <Dashboard summary={summary} />;
}
