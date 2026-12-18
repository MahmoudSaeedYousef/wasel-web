import type { Metadata } from "next";
import NotificationPreferences from "@/components/notification-preferences";

export const metadata: Metadata = { title: "تفضيلات الإشعارات" };

export default function NotificationPreferencesPage() {
  return (
    <div className="wrap">
      <section>
        <NotificationPreferences />
      </section>
    </div>
  );
}
