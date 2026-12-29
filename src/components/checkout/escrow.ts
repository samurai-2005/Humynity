import { rememberPayment } from "@/components/checkout/task-draft";

export const MIN_BUDGET_INR = 500;
export const PLATFORM_FEE_PERCENT = 30;

/** Mirrors the fee calculation in /api/escrow/create-hold. */
export function getEscrowBreakdown(budgetInr: number) {
  const budget = Math.max(0, Math.floor(Number(budgetInr) || 0));
  const platformFee = Math.round(budget * (PLATFORM_FEE_PERCENT / 100));
  return { budget, platformFee, total: budget + platformFee };
}

/** Body of POST /api/escrow/create-hold. */
export interface CreateHoldPayload {
  posterId: string;
  title: string;
  description: string;
  baseBudget: number;
  timeLimit: number;
  category: string;
  selectedSkills: string[];
  executionMode?: "live_workspace" | "async_task";
  modeRationale?: string;
  clientActionInstruction?: string;
  manifestRaw?: string;
  githubUrl?: string | null;
}

export interface EscrowHold {
  orderId: string;
  gigId: string;
  /** In paise. */
  amount: number;
  currency: string;
}

export async function createEscrowHold(payload: CreateHoldPayload): Promise<EscrowHold> {
  const res = await fetch("/api/escrow/create-hold", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.orderId || !data?.gigId) {
    throw new Error(data?.error || "We couldn't start the payment. Please try again.");
  }
  return data as EscrowHold;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: "payment.failed", handler: (res: { error?: { description?: string } }) => void) => void;
}

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

const getRazorpay = () => (window as unknown as { Razorpay?: RazorpayConstructor }).Razorpay;

async function loadRazorpay(): Promise<RazorpayConstructor> {
  if (!getRazorpay()) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.onload = () => resolve();
      script.onerror = () => {
        script.remove();
        reject(new Error("Razorpay couldn't load. Check your connection and try again."));
      };
      document.body.appendChild(script);
    });
  }
  const Razorpay = getRazorpay();
  if (!Razorpay) throw new Error("Razorpay couldn't load. Please try again.");
  return Razorpay;
}

export type CheckoutResult =
  | { status: "paid"; paymentId: string }
  | { status: "dismissed"; reason: string | null };

/** Opens Razorpay Checkout and resolves once the buyer pays or closes it. */
export async function openRazorpayCheckout(
  hold: EscrowHold,
  { title, email, name }: { title: string; email?: string; name?: string }
): Promise<CheckoutResult> {
  const Razorpay = await loadRazorpay();
  return new Promise((resolve) => {
    let lastFailure: string | null = null;
    const checkout = new Razorpay({
      key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
      amount: hold.amount,
      currency: hold.currency || "INR",
      name: "Humynity",
      description: `Escrow hold: ${title}`.slice(0, 250),
      order_id: hold.orderId,
      prefill: { email, name },
      theme: { color: "#00AEEF" },
      handler: (res: { razorpay_payment_id: string }) =>
        resolve({ status: "paid", paymentId: res.razorpay_payment_id }),
      modal: { ondismiss: () => resolve({ status: "dismissed", reason: lastFailure }) },
    });
    // Checkout stays open after a failure so the buyer can try another method.
    checkout.on("payment.failed", (res) => {
      lastFailure = res.error?.description || "The payment was declined.";
    });
    checkout.open();
  });
}

/** Stores the payment on the gig and alerts the best-ranked specialist. */
export async function dispatchGig(body: {
  gigId: string;
  paymentId?: string;
  jobCategory?: string;
  jobSkills?: string[];
  jobTier?: string;
}): Promise<{ status?: string; message?: string }> {
  const res = await fetch("/api/dispatch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || "We couldn't alert a specialist. Please try again.");
  return data ?? {};
}

/** First dispatch after payment. A failure isn't fatal: /buyer/radar retries with the remembered payment id. */
export async function dispatchPaidGig(
  gigId: string,
  paymentId: string,
  task: { category: string; skills: string[]; budgetInr: number }
): Promise<void> {
  rememberPayment(gigId, paymentId);
  try {
    await dispatchGig({
      gigId,
      paymentId,
      jobCategory: task.category,
      jobSkills: task.skills,
      jobTier: task.budgetInr >= 5000 ? "T4" : "T2",
    });
  } catch (err) {
    console.error("[Checkout] First dispatch failed:", err);
  }
}
