import Link from "next/link";
export default function NotFound() {
  return <div className="wrap"><section style={{ textAlign: "center" }}><h2>الصفحة دي مش موجودة</h2><p className="section-sub">ممكن تكون الحالة اتقفلت أو اللينك اتغير.</p><Link className="btn btn-primary" href="/cases">شوف الحالات</Link></section></div>;
}
