import type { Metadata } from "next";
import FavoritesFlow from "@/components/favorites-flow";

export const metadata: Metadata = { title: "حالاتي المحفوظة" };
export default function FavoritesPage() {
  return (
    <div className="wrap"><section>
      <h2>حالاتي المحفوظة</h2>
      <FavoritesFlow />
    </section></div>
  );
}
