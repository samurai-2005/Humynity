import "server-only";
import { errorMessage } from "@/lib/server/auth";

const TIMEOUT_MS = 15000;

interface RazorpayResponse {
  ok: boolean;
  /** 0 when Razorpay couldn't be reached, so the outcome is unknown. */
  status: number;
  data: Record<string, unknown>;
  error: string | null;
}

/** Only an explicit rzp_test_ key counts as test mode. A missing key must never unlock sandbox shortcuts. */
export function isRazorpayTestMode(): boolean {
  return (process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ?? "").startsWith("rzp_test_");
}

/**
 * Payments made up by /api/escrow/test-bypass, which Razorpay has never heard of. Real IDs have no second
 * underscore, and with live keys this is always false, so those always go to Razorpay.
 */
function isBypassedTestPayment(paymentId: string): boolean {
  return isRazorpayTestMode() && paymentId.startsWith("pay_test_");
}

/** Calls the Razorpay API. Never throws: network failures come back as status 0. */
export async function razorpayRequest(
  path: string,
  init: { method?: "GET" | "POST"; body?: unknown; headers?: Record<string, string> } = {}
): Promise<RazorpayResponse> {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    return { ok: false, status: 0, data: {}, error: "Razorpay keys are not configured." };
  }
  try {
    const res = await fetch(`https://api.razorpay.com/v1${path}`, {
      method: init.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
        ...init.headers,
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const apiError = data.error as { description?: string } | undefined;
    return {
      ok: res.ok,
      status: res.status,
      data,
      error: res.ok ? null : apiError?.description || `Razorpay returned HTTP ${res.status}.`,
    };
  } catch (err) {
    return { ok: false, status: 0, data: {}, error: errorMessage(err, "Razorpay is unreachable.") };
  }
}

export interface PaidGig {
  razorpay_order_id: string | null;
  razorpay_payment_id?: string | null;
  total_escrow: number | string | null;
}

const toPaise = (rupees: number | string | null) => Math.round((Number(rupees) || 0) * 100);

/**
 * Confirms with Razorpay that this payment belongs to the gig's order, covers the full escrow and hasn't
 * been refunded, then captures it if it is only authorized. Returns an error message, or null on success.
 */
export async function ensurePaymentCaptured(gig: PaidGig, paymentId: string): Promise<string | null> {
  if (isBypassedTestPayment(paymentId)) return null;

  const path = `/payments/${encodeURIComponent(paymentId)}`;
  const expected = toPaise(gig.total_escrow);

  const lookup = await razorpayRequest(path);
  if (!lookup.ok) return lookup.error;
  const payment = lookup.data;
  if (!gig.razorpay_order_id || payment.order_id !== gig.razorpay_order_id) {
    return "This payment belongs to a different order.";
  }
  if (expected <= 0 || payment.amount !== expected || payment.currency !== "INR") {
    return "The payment amount doesn't match this task.";
  }
  if (Number(payment.amount_refunded) > 0) return "This payment has been refunded.";
  if (payment.status === "captured") return null;
  if (payment.status !== "authorized") return `The payment is '${payment.status}', not authorized.`;

  const capture = await razorpayRequest(`${path}/capture`, {
    method: "POST",
    body: { amount: expected, currency: "INR" },
  });
  if (capture.ok && capture.data.status === "captured") return null;

  // The webhook and the browser can both try to capture. The loser gets an error although it worked.
  const recheck = await razorpayRequest(path);
  if (recheck.ok && recheck.data.status === "captured") return null;
  return capture.error ?? "Razorpay didn't capture the payment.";
}

export type RefundResult =
  | { ok: true; refundId: string | null; status: "refunded" | "released" }
  | { ok: false; error: string };

/** Refunds a captured payment in full. Calling it again after a successful refund is safe. */
export async function refundPayment(paymentId: string, gigId: string): Promise<RefundResult> {
  if (isBypassedTestPayment(paymentId)) {
    return { ok: true, refundId: `rfnd_test_${Date.now()}`, status: "refunded" };
  }

  const path = `/payments/${encodeURIComponent(paymentId)}`;
  const lookup = await razorpayRequest(path);
  if (!lookup.ok) return { ok: false, error: lookup.error ?? "Payment lookup failed." };

  if (lookup.data.status === "refunded") return { ok: true, refundId: null, status: "refunded" };
  // Razorpay only refunds captured payments. It releases uncaptured ones by itself.
  if (lookup.data.status !== "captured") return { ok: true, refundId: null, status: "released" };

  const refund = await razorpayRequest(`${path}/refund`, {
    method: "POST",
    body: { notes: { reason: "Task cancelled", gig_id: gigId } },
  });
  if (refund.ok) return { ok: true, refundId: String(refund.data.id ?? ""), status: "refunded" };

  // A timed-out request may still have gone through.
  const recheck = await razorpayRequest(path);
  if (recheck.ok && recheck.data.status === "refunded") {
    return { ok: true, refundId: null, status: "refunded" };
  }
  return { ok: false, error: refund.error ?? "Razorpay didn't accept the refund." };
}
