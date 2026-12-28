import { redirect } from "next/navigation";
import { findWorkArea, getCreateTaskHref } from "@/lib/constants/categories";

export default async function BuyerPostJobRedirect({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { category } = await searchParams;
  redirect(getCreateTaskHref(typeof category === "string" ? findWorkArea(category) : undefined));
}
