import { redirect } from "next/navigation";

export default async function LegacyCreateTask({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { category } = await searchParams;
  redirect(typeof category === "string" ? `/buyer/post-job?category=${encodeURIComponent(category)}` : "/buyer/post-job");
}
