import type { Metadata } from "next";
import NotificationsFlow from "@/components/notifications-flow";

export const metadata: Metadata = { title: "الإشعارات" };

export default function NotificationsPage() {
  return (
    <div className="wrap">
      <section>
        <NotificationsFlow />
      </section>
    </div>
  );
}
