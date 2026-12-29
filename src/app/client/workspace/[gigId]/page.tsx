import { redirect } from "next/navigation";

export default async function LegacyWorkspace({ params }: { params: Promise<{ gigId: string }> }) {
  const { gigId } = await params;
  redirect(`/workplace/${encodeURIComponent(gigId)}`);
}
