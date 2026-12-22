import { getServerPool } from "@/lib/server-db";

export type PaymentProvider = "notchpay" | "saspay";
export type CheckoutInput = {
  provider: PaymentProvider;
  reference: string;
  amountXaf: number;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  returnUrl: string;
  resourceDescription: string;
};
export type CheckoutResult = {
  checkoutUrl: string;
  providerTransactionId: string | null;
};

function requireHttpsUrl(value: string, name: string): string {
  let url: URL;
  try { url = new URL(value); } catch { throw new Error(name + " must be a valid HTTPS URL."); }
  if (url.protocol !== "https:") throw new Error(name + " must use HTTPS.");
  return url.toString();
}

async function providerRequest(url: string, init: RequestInit): Promise<Record<string, unknown>> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) });
  const raw = await response.text();
  let body: Record<string, unknown> = {};
  try { body = raw ? JSON.parse(raw) as Record<string, unknown> : {}; } catch { body = {}; }
  if (!response.ok) {
    // Provider messages are intentionally not returned to customers; they can contain account details.
    console.error("Nettio payment provider request failed", { status: response.status });
    throw new Error("The payment provider could not create a checkout session. Check merchant pay-in access and XAF/CM configuration.");
  }
  return body;
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function secureCheckoutUrl(value: unknown, provider: PaymentProvider): string {
  if (typeof value !== "string" || value.length > 2048) throw new Error("The provider did not return a valid checkout link.");
  let url: URL;
  try { url = new URL(value); } catch { throw new Error("The provider returned an invalid checkout link."); }
  const allowedHost = provider === "notchpay" ? url.hostname === "pay.notchpay.co" || url.hostname.endsWith(".notchpay.co")
    : url.hostname === "pay.saspay.me" || url.hostname.endsWith(".saspay.me");
  if (url.protocol !== "https:" || !allowedHost) throw new Error("The provider returned an unexpected checkout domain.");
  return url.toString();
}

export async function createProviderCheckout(input: CheckoutInput): Promise<CheckoutResult> {
  const returnUrl = requireHttpsUrl(input.returnUrl, "NETTIO_PAYMENT_CALLBACK_URL");
  if (!Number.isSafeInteger(input.amountXaf) || input.amountXaf < 1) throw new Error("Payment amount is invalid.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.customerEmail)) throw new Error("A valid customer email address is required.");

  if (input.provider === "notchpay") {
    const key = process.env.NOTCHPAY_PUBLIC_KEY;
    if (!key) throw new Error("NOTCHPAY_PUBLIC_KEY is not configured.");
    const environment = (process.env.NOTCHPAY_ENVIRONMENT ?? "test").toLowerCase();
    if (environment !== "test" && environment !== "live") throw new Error("NOTCHPAY_ENVIRONMENT must be test or live.");
    if (environment === "test" && !key.startsWith("test_")) throw new Error("Test mode requires a NotchPay test key.");
    if (environment === "live" && key.startsWith("test_")) throw new Error("Live mode cannot use a NotchPay test key.");

    const body = await providerRequest("https://api.notchpay.co/payments", {
      method: "POST",
      headers: { Authorization: key, "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: input.amountXaf,
        currency: "XAF",
        customer: { name: input.customerName, email: input.customerEmail, phone: input.customerPhone },
        description: input.resourceDescription.slice(0, 240),
        callback: returnUrl,
        reference: input.reference
      })
    });
    const data = object(body.data);
    const url = secureCheckoutUrl(data.authorization_url ?? body.authorization_url, "notchpay");
    const transaction = object(data.transaction ?? body.transaction);
    const transactionId = typeof transaction.id === "string" ? transaction.id : null;
    return { checkoutUrl: url, providerTransactionId: transactionId };
  }

  const key = process.env.SASPAY_API_KEY;
  if (!key) throw new Error("SASPAY_API_KEY is not configured.");
  const environment = (process.env.SASPAY_ENVIRONMENT ?? "sandbox").toLowerCase();
  if (environment !== "sandbox" && environment !== "live") throw new Error("SASPAY_ENVIRONMENT must be sandbox or live.");
  if (environment === "sandbox" && !key.startsWith("sk_test")) throw new Error("SasPay sandbox mode requires an sk_test key.");
  if (environment === "live" && !key.startsWith("sk_live")) throw new Error("SasPay live mode requires an sk_live key.");
  const base = environment === "sandbox" ? "https://sandbox-api.saspay.me/api/v1" : "https://api.saspay.me/api/v1";
  const body = await providerRequest(base + "/checkout-sessions/", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: input.amountXaf.toFixed(2),
      currency: "XAF",
      country: "CM",
      description: input.resourceDescription.slice(0, 240),
      customer_email: input.customerEmail,
      customer_name: input.customerName,
      customer_phone: input.customerPhone,
      return_url: returnUrl,
      metadata: { nettio_payment_reference: input.reference }
    })
  });
  const data = object(body.data ?? body);
  const url = secureCheckoutUrl(data.checkout_url, "saspay");
  const transactionId = typeof data.id === "string" ? data.id : null;
  return { checkoutUrl: url, providerTransactionId: transactionId };
}

export function verifyHmacSha256(rawBody: string, signature: string, secret: string): boolean {
  if (!signature || !secret || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = Buffer.from(
    require("node:crypto").createHmac("sha256", secret).update(rawBody).digest("hex"),
    "utf8"
  );
  const actual = Buffer.from(signature, "utf8");
  return expected.length === actual.length && require("node:crypto").timingSafeEqual(expected, actual);
}

export function verifySasPayWebhook(rawBody: string, signature: string, timestamp: string, secret: string): boolean {
  const seconds = Number(timestamp);
  if (!Number.isInteger(seconds) || Math.abs(Math.floor(Date.now() / 1000) - seconds) > 300) return false;
  if (!/^[a-f0-9]{64}$/i.test(signature) || !secret) return false;
  const crypto = require("node:crypto") as typeof import("node:crypto");
  const expected = Buffer.from(crypto.createHmac("sha256", secret).update(timestamp + "." + rawBody).digest("hex"), "utf8");
  const actual = Buffer.from(signature, "utf8");
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

export async function getPaymentForReference(provider: PaymentProvider, reference: string) {
  const result = await getServerPool().query(
    "select id,reference,amount_xaf,status from public.payments where provider=$1 and reference=$2 limit 1",
    [provider, reference]
  );
  return result.rows[0] ?? null;
}
