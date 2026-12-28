import { redirect } from "next/navigation";

export default async function BuyerRadarRedirect({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { gigId } = await searchParams;
  redirect(
    typeof gigId === "string"
      ? `/client/radar?gigId=${encodeURIComponent(gigId)}`
      : "/client/radar"
  );
}
