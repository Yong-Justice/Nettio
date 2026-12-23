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
  const apiOrigin = process.env.NETTIO_API_URL?.replace(/\\/$/, "");
  if (!cookie || !apiOrigin) return null;

  try {
    const response = await fetch(`${apiOrigin}/api/v1/admin/me`, {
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
