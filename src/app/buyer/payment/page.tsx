import { redirect } from "next/navigation";

export default function BuyerPaymentRedirect() {
  redirect("/client/post-job/create");
}
