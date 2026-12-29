export type WorkplaceRole = "client" | "specialist";

export const ROLE_LABELS: Record<WorkplaceRole, string> = {
  client: "Buyer",
  specialist: "Expert",
};

/** Guards hrefs built from user-supplied links. */
export function isHttpUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}
