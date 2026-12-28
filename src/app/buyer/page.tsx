import { redirect } from "next/navigation";

export default function BuyerRedirect() {
  redirect("/client/post-job");
}
