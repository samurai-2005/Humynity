import { redirect } from "next/navigation";

export default function ExpertRedirect() {
  redirect("/worker/dashboard");
}
