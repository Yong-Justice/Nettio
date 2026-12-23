import { headers } from "next/headers";
import { redirect } from "next/navigation";
import OperationsConsole from "./operations-console";

export const dynamic = "force-dynamic";

type StaffPayload = {
  data?: {
    staff?: {
      twoFactorEnabled?: boolean;
      mustEnroll2FA?: boolean;
    };
  };
};

async function getVerifiedStaffState() {
  const cookie = (await headers()).get("cookie");
  const configuredApiOrigin = process.env.NETTIO_API_URL?.trim();
  if (!cookie || !configuredApiOrigin) return null;

  let sessionCheckUrl: URL;
  try {
    const apiOrigin = new URL(configuredApiOrigin);
    const trustedHosts = new Set(["nettio-api-areniq.vercel.app", "nettio-api.vercel.app"]);
    if (apiOrigin.protocol !== "https:" || !trustedHosts.has(apiOrigin.hostname)) return null;
    sessionCheckUrl = new URL("/api/v1/admin/me", apiOrigin);
  } catch {
    return null;
  }

  try {
    const response = await fetch(sessionCheckUrl, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Cookie: cookie
      },
      cache: "no-store",
      redirect: "manual"
    });
    if (!response.ok) return null;

    const payload = await response.json() as StaffPayload;
    return payload.data?.staff ?? null;
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const staff = await getVerifiedStaffState();

  if (!staff) redirect("/login");
  if (!staff.twoFactorEnabled || staff.mustEnroll2FA) {
    redirect("/security/two-factor");
  }

  return <OperationsConsole />;
}
