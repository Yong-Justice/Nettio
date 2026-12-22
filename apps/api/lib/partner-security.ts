import { requireCustomer, type CustomerContext } from "@/lib/customer-auth";
import { getServerPool, jsonError } from "@/lib/server-db";

export type PartnerContext = {
  customer: CustomerContext;
  partner: {
    id: string;
    displayName: string;
    verificationStatus: string;
    operatingStatus: string;
    acceptingJobs: boolean;
    serviceCapacity: number;
    activeJobs: number;
  };
};

export async function requirePartner(request: Request, options?: { active?: boolean; verified?: boolean }): Promise<
  | { ok: true; partner: PartnerContext }
  | { ok: false; response: Response }
> {
  const identity = await requireCustomer(request);
  if (!identity.ok) return identity;

  const result = await getServerPool().query(
    `select id,display_name,verification_status,operating_status,accepting_jobs,service_capacity,active_jobs
       from public.partner_profiles where owner_user_id=$1 limit 1`,
    [identity.customer.userId]
  );
  if (result.rowCount !== 1) {
    return { ok:false,response:jsonError("No Nettio partner profile is linked to this account.",403,"PARTNER_PROFILE_REQUIRED") };
  }
  const row=result.rows[0];
  if (options?.verified && row.verification_status !== "verified") {
    return { ok:false,response:jsonError("Your partner profile is awaiting Nettio verification.",403,"PARTNER_NOT_VERIFIED") };
  }
  if (options?.active && (row.operating_status !== "active" || row.accepting_jobs !== true)) {
    return { ok:false,response:jsonError("Your partner account is not currently accepting jobs.",403,"PARTNER_NOT_ACTIVE") };
  }

  return {
    ok:true,
    partner:{
      customer:identity.customer,
      partner:{
        id:row.id,displayName:row.display_name,
        verificationStatus:row.verification_status,
        operatingStatus:row.operating_status,
        acceptingJobs:row.accepting_jobs===true,
        serviceCapacity:Number(row.service_capacity),
        activeJobs:Number(row.active_jobs)
      }
    }
  };
}
