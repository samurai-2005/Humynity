/** The brief carried from /buyer/post-job to /buyer/payment. Kept in this tab only. */
export interface TaskDraft {
  posterId: string;
  category: string;
  title: string;
  description: string;
  deliverables: string;
  skills: string[];
  budgetInr: number;
  timeLimitHours: number;
}

/** What Razorpay Checkout returns after a payment. /api/escrow/verify checks the signature. */
export interface PaymentProof {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

const DRAFT_KEY = "humynity:task-draft";
const paymentKey = (gigId: string) => `humynity:payment:${gigId}`;

export function saveTaskDraft(draft: TaskDraft): void {
  sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
}

/** Returns the draft only to the account that wrote it. */
export function readTaskDraft(posterId?: string): TaskDraft | null {
  if (typeof window === "undefined" || !posterId) return null;
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null") as TaskDraft | null;
    return draft?.posterId === posterId && Array.isArray(draft.skills) ? draft : null;
  } catch {
    return null;
  }
}

export function clearTaskDraft(): void {
  sessionStorage.removeItem(DRAFT_KEY);
}

/** Remembers the payment in this tab, so a failed /api/escrow/verify call can be retried. */
export function rememberPayment(gigId: string, proof: PaymentProof): void {
  sessionStorage.setItem(paymentKey(gigId), JSON.stringify(proof));
}

export function recallPayment(gigId: string): PaymentProof | null {
  if (typeof window === "undefined") return null;
  try {
    const proof = JSON.parse(sessionStorage.getItem(paymentKey(gigId)) ?? "null") as PaymentProof | null;
    return proof?.razorpay_signature ? proof : null;
  } catch {
    return null;
  }
}

/** gigs has no deliverables column, so they travel inside the description. */
export function composeDescription(draft: Pick<TaskDraft, "description" | "deliverables">): string {
  const items = draft.deliverables
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  if (items.length === 0) return draft.description;
  return `${draft.description}\n\nExpected deliverables:\n${items.map((item) => `- ${item}`).join("\n")}`;
}
