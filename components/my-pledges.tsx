"use client";
import Link from "next/link";
import { imageUrl } from "@/lib/api";
import { hoursFromDeadline, hoursLeftText } from "@/lib/donation-ui";
import { PLEDGE_STATUS_LABEL, type MyPledge } from "@/lib/types";
import { CancelPledgeButton, PledgeProofUpload } from "./pledge-actions";

// تعهداتي العينية في أثري: الإلغاء للمعلّق بس، والإثبات بعد قبول
// الحكيم خلال ٤٨ ساعة والمتأخر مقبول، وصورة الإثبات لصاحب التعهد
// بس ومن غير كشف هوية الأسرة.
export default function MyPledges({ pledges, onChanged }: {
  pledges: MyPledge[]; onChanged: () => void;
}) {
  if (!pledges.length) return null;
  return (
    <>
      <h3 style={{ marginTop: 22 }}>تعهداتي العينية</h3>
      {pledges.map((p) => {
        const hours = p.hoursLeftToConfirm ?? hoursFromDeadline(p.confirmDeadline);
        const proofHours = hoursFromDeadline(p.proofDeadline);
        const proofImg = imageUrl(p.proofPhotoUrl);
        return (
          <div key={p.id} className="my-case">
            <div className="case-item-head">
              <h3>
                {p.caseId
                  ? <Link href={`/cases/${p.caseId}`}>{p.caseTitle}</Link>
                  : p.caseTitle}
              </h3>
              <span className={`badge ${p.status === "Delivered" ? "done"
                : p.status === "Rejected" ? "rejected"
                : p.status === "Pending" ? "wait" : "review"}`}>
                {PLEDGE_STATUS_LABEL[p.status] ?? p.status}
              </span>
            </div>
            <p className="meta">
              {p.quantity ? <>{p.quantity} </> : null}{p.itemName ?? "بند عيني"}
              {" · "}{new Date(p.createdAt).toLocaleDateString("ar-EG")}
            </p>

            {p.status === "Pending" && (
              <>
                {hours !== null && (
                  <p style={{ color: "#7A5A12", fontWeight: 600, marginTop: 6 }}>
                    {hoursLeftText(hours)} لو الحكيم ما أكّدش
                  </p>
                )}
                <div style={{ marginTop: 10 }}>
                  <CancelPledgeButton pledge={p} onCancelled={onChanged} />
                </div>
              </>
            )}

            {p.status === "Verified" && p.requiresProof && !p.proofSubmitted && (
              <div style={{ marginTop: 10 }}>
                <p style={{ fontWeight: 600 }}>
                  ارفع صورة الإثبات الخاصة بتعهدك في حالة {p.caseTitle}
                </p>
                {proofHours !== null && proofHours > 0 && (
                  <p style={{ color: "#7A5A12", fontWeight: 600 }}>
                    ارفع الإثبات خلال {proofHours} ساعة
                  </p>
                )}
                <div style={{ marginTop: 8 }}>
                  <PledgeProofUpload pledge={p} onUploaded={onChanged} />
                </div>
              </div>
            )}
            {p.status === "Verified" && p.proofSubmitted && (
              <p style={{ color: "#14532D", fontWeight: 600, marginTop: 8 }}>
                الإثبات اترفع، وهو بانتظار تأكيد الحكيم.
              </p>
            )}

            {p.status === "Delivered" && (
              <div style={{ marginTop: 10 }}>
                <p style={{ color: "#14532D", fontWeight: 600 }}>
                  تم التسليم{p.proofSubmitted ? " · الإثبات اترفع" : ""}
                </p>
                {proofImg && (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className="proof-img" src={proofImg} alt="صورة إثبات التسليم" loading="lazy" />
                    <p style={{ color: "#5B6B70", fontSize: 14 }}>
                      الصورة دي بتوصل لصاحب التعهد بس، ومن غير ما تكشف هوية الأسرة.
                    </p>
                  </>
                )}
              </div>
            )}

            {p.status === "Rejected" && p.rejectionReason && (
              <div className="reject-reason">سبب الرفض: {p.rejectionReason}</div>
            )}
            {p.status === "Verified" && (
              <p style={{ color: "#5B6B70", fontSize: 14, marginTop: 8 }}>
                بعد قبول الحكيم مفيش إلغاء من عندك؛ لو حصل ظرف، تواصل مع الإدارة.
              </p>
            )}
          </div>
        );
      })}
    </>
  );
}
