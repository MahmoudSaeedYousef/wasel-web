import type { Metadata } from "next";
import { HakimUsersFlow } from "@/components/hakim-admin";
export const metadata: Metadata = { title: "المستخدمون والباحثون" };
export default function HakimUsersPage() {
  return (
    <div className="wrap"><section>
      <HakimUsersFlow />
    </section></div>
  );
}
