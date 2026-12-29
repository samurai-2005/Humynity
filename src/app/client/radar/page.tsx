import { redirect } from "next/navigation";

export default async function LegacyRadar({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { gigId } = await searchParams;
  redirect(typeof gigId === "string" ? `/buyer/radar?gigId=${encodeURIComponent(gigId)}` : "/buyer/radar");
}
