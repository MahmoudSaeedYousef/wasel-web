import type { Metadata } from "next";
import MyFlow from "@/components/my-flow";
export const metadata: Metadata = { title: "أثري" };
export default function MyPage() {
  return <div className="wrap"><section><h2 style={{ textAlign: "center" }}>أثري</h2><p className="section-sub" style={{ textAlign: "center" }}>تبرعاتك وأثرها، في مكان واحد.</p><MyFlow /></section></div>;
}
