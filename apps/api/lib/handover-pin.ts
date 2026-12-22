import { createHmac, timingSafeEqual } from "node:crypto";

function key(): Buffer {
  const secret = process.env.CUSTOMER_TOKEN_SECRET;
  if (!secret || secret.length < 32) throw new Error("Handover PIN signing is not configured.");
  return createHmac("sha256", secret).update("nettio-logistics-handover-v1").digest();
}

export type HandoverKind = "pickup" | "delivery";

export function deriveHandoverPin(taskId: string, customerId: string, kind: HandoverKind): string {
  const digest = createHmac("sha256", key())
    .update(taskId + ":" + customerId + ":" + kind)
    .digest();
  const value = digest.readUInt32BE(0) % 1_000_000;
  return String(value).padStart(6, "0");
}

export function hashHandoverPin(taskId: string, customerId: string, kind: HandoverKind, pin: string): string {
  return createHmac("sha256", key())
    .update(taskId + ":" + customerId + ":" + kind + ":" + pin)
    .digest("hex");
}

export function verifyHandoverPin(
  taskId: string,
  customerId: string,
  kind: HandoverKind,
  supplied: string,
  storedHash: string
): boolean {
  if (!/^\d{6}$/.test(supplied) || !/^[a-f0-9]{64}$/i.test(storedHash)) return false;
  const expected = Buffer.from(hashHandoverPin(taskId, customerId, kind, supplied), "hex");
  const actual = Buffer.from(storedHash, "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
