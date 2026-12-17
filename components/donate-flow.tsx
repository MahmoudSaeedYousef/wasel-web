"use client";
import { useEffect, useRef, useState } from "react";
import type { TransferMethod, WaselCase } from "@/lib/types";
import { egp } from "@/lib/format";
import { apiFetch, getToken } from "@/lib/client";

const PURPOSES = [
  ["Sadaqa", "صدقة"], ["ZakatMal", "زكاة مال"], ["SadaqaJariya", "صدقة جارية"],
  ["Feeding", "إطعام"], ["ZakatFitr", "زكاة فطر"],
] as const;
const KIND_LABEL: Record<string, string> = { InstaPay: "إنستاباي", VodafoneCash: "فودافون كاش" };

type Result = { code: string; surplus: boolean; message?: string };

export default function DonateFlow({ waselCase, methods }: { waselCase?: WaselCase; methods: TransferMethod[] }) {
  const [amount, setAmount] = useState("");
  const [purpose, setPurpose] = useState<string>("Sadaqa");
  const [methodId, setMethodId] = useState(methods[0]?.id ?? "");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rateWait, setRateWait] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [choice, setChoice] = useState<string | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const submitting = useRef(false);

  useEffect(() => { setLoggedIn(!!getToken()); }, []);
  const method = methods.find((m) => m.id === methodId);
  const remaining = waselCase?.remainingToPledge ?? Infinity;
  const nearClose = !!waselCase && waselCase.targetAmount > 0 && remaining / waselCase.targetAmount <= 0.25 && remaining > 0;
  const amt = Number(amount);

  async function submit(paidAlready: boolean) {
    if (submitting.current) return;
    setError(null); setRateWait(null);
    if (!amt || amt <= 0) { setError("اكتب مبلغ التبرع الأول."); return; }
    if (waselCase && amt > remaining && !paidAlready) {
      setError(`المبلغ أكبر من المتبقي على الحالة (${egp(remaining)}). قلّل المبلغ، أو لو حوّلت فعلًا دوس «أتممت الدفع بالفعل» تحت.`);
      return;
    }
    if (!methodId) { setError("اختار وسيلة التحويل."); return; }
    if (!receipt) { setError("ارفع صورة الإيصال عشان نسجل تبرعك."); return; }
    submitting.current = true; setBusy(true);
    try {
      const form = new FormData();
      form.set("amount", String(amt));
      form.set("purpose", purpose);
      form.set("transferMethodId", methodId);
      if (waselCase) form.set("caseId", waselCase.id);
      if (name) form.set("donorName", name);
      if (phone) form.set("donorPhone", phone);
      form.set("receipt", receipt);
      const res = await apiFetch(loggedIn ? "/api/donations" : "/api/donations/guest", { method: "POST", body: form });
      const body = await res.json().catch(() => ({}));
      const data = body?.data ?? body;
      const code = data?.trackingCode ?? data?.code ?? data?.donationCode;
      if (res.status === 429) {
        const retry = Number(res.headers.get("Retry-After") ?? data?.retryAfterSeconds ?? 0);
        setRateWait(retry > 0 ? retry : null);
        setError("rate");
        return;
      }
      if (code) {
        const surplus = /surplus/i.test(String(data?.status ?? "")) || data?.isSurplus === true;
        setResult({ code, surplus, message: body?.message });
        return;
      }
      setError(body?.message || "حصلت مشكلة في تسجيل التبرع. المبلغ والإيصال محفوظين هنا، جرّب تاني.");
    } catch {
      setError("الاتصال قطع. المبلغ والإيصال محفوظين هنا زي ما هم، جرّب تاني.");
    } finally { submitting.current = false; setBusy(false); }
  }

  async function surplusChoice(kind: "redirect" | "refund") {
    if (!result) return;
    setBusy(true);
    try {
      const res = await apiFetch(`/api/donations/track/${result.code}/${kind === "redirect" ? "redirect-surplus" : "request-refund"}`, { method: "POST" });
      if (res.ok) setChoice(kind === "redirect" ? "تمام، طلبك اتسجل: المبلغ هيتحول لحالة مشابهة مفتوحة بعد اعتماد الحكيم، وبنفس كود المتابعة." : "تمام، طلب الاسترداد اتسجل عند الحكيم، وهيتواصل معاك لإتمام الاسترجاع بره الموقع. كودك هو مرجعك.");
      else setChoice("ما قدرناش نسجل اختيارك دلوقتي. كود المتابعة محفوظ، جرّب من صفحة «تابع تبرعك» أو كلمنا واتساب بالكود.");
    } catch { setChoice("الاتصال قطع. كود المتابعة محفوظ، جرّب تاني من صفحة «تابع تبرعك»."); }
    finally { setBusy(false); }
  }

  if (result) {
    return (
      <div className="panel" id="donate">
        <h2>{result.surplus ? "تبرعك اتسجل، وفيه اختيار ليك" : "تبرعك اتسجل، جزاك الله خيرًا"}</h2>
        {result.surplus ? (
          <p>حد تاني كمّل المبلغ المتبقي على الحالة قبل ما تبرعك يتسجل، فمبلغك بقى فائض. ما ضاعش: اختار يتحول لحالة مشابهة أو تطلب استرداده، واختيارك بيتسجل على نفس الكود.</p>
        ) : (
          <p>الدفع مؤقت لحد ما الحكيم يراجع الإيصال ويأكده. احفظ كود المتابعة ده، بيه تقدر تتابع تبرعك لحد التسليم.</p>
        )}
        <div className="code-big">{result.code}</div>
        {result.surplus && !choice && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button className="btn btn-primary" disabled={busy} onClick={() => surplusChoice("redirect")}>حوّله لحالة مشابهة</button>
            <button className="btn btn-ghost" disabled={busy} onClick={() => surplusChoice("refund")}>اطلب استرداده</button>
          </div>
        )}
        {choice && <div className="notice ok">{choice}</div>}
        <p style={{ marginTop: 16 }}><a className="btn btn-ghost" href={`/track?code=${result.code}`}>تابع تبرعك بالكود</a></p>
      </div>
    );
  }

  return (
    <div className="panel" id="donate">
      <h2>{waselCase ? "تبرع للحالة دي" : "تبرع عام"}</h2>
      <p className="section-sub" style={{ marginBottom: 14 }}>
        {waselCase ? <>المتبقي على الحالة <b>{egp(Math.max(0, remaining))}</b>. </> : "تبرعك بيروح لأكتر حالة محتاجة حسب تصنيفه. "}
        مفيش نسبة بتتاخد من تبرعك{loggedIn ? "" : "، وتقدر تتبرع من غير حساب"}.
      </p>
      {nearClose && (
        <div className="notice warn">الحالة قربت تكتمل، فالدفع عليها بالدور: كل متبرع له 3 دقايق يكمل فيهم. لو حد كمّل قبلك وانت حوّلت فعلًا، تبرعك بيتسجل بكود وتختار يتحول لحالة مشابهة أو تسترده.</div>
      )}
      {error === "rate" ? (
        <div className="notice warn">
          <b>استنى شوية قبل ما تحاول تاني.</b><br />
          وصلنا لعدد المحاولات المسموح بيه في وقت قصير، وده إجراء حماية عشان التبرعات تتسجل صح. ما اتخصمش منك حاجة، والمبلغ والإيصال اللي اخترتهم محفوظين هنا زي ما هم.
          {rateWait ? <> تقدر تحاول تاني بعد حوالي {Math.ceil(rateWait / 60)} دقيقة.</> : null}
          <br />لو كنت حوّلت فعلًا أو محتاج مساعدة عشان تكمل، كلمنا واتساب وهنساعدك على طول.
        </div>
      ) : error ? <div className="notice err">{error}</div> : null}

      <div className="field">
        <label htmlFor="amount">المبلغ بالجنيه</label>
        <div className="chips">
          {[50, 100, 200, 500].map((v) => (
            <button key={v} type="button" className={`chip ${amt === v ? "sel" : ""}`} onClick={() => setAmount(String(v))}>{v}</button>
          ))}
        </div>
        <input id="amount" inputMode="numeric" type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="أو اكتب مبلغ تاني" />
      </div>

      <div className="field">
        <label>تصنيف تبرعك</label>
        <div className="chips">
          {PURPOSES.map(([v, label]) => (
            <button key={v} type="button" className={`chip ${purpose === v ? "sel" : ""}`} onClick={() => setPurpose(v)}>{label}</button>
          ))}
        </div>
      </div>

      <div className="field">
        <label htmlFor="method">وسيلة التحويل</label>
        <select id="method" value={methodId} onChange={(e) => setMethodId(e.target.value)}>
          {methods.map((m) => <option key={m.id} value={m.id}>{KIND_LABEL[m.kind] ?? m.kind}</option>)}
        </select>
        {method && (
          <div className="notice info">
            حوّل {amt > 0 ? <b>{egp(amt)}</b> : "المبلغ"} على {KIND_LABEL[method.kind] ?? method.kind}: <b dir="ltr">{method.number}</b>
            {method.recipientName ? <> باسم {method.recipientName}</> : null}
            {method.noteInstruction ? <><br />{method.noteInstruction}</> : null}
            <br />رسوم التحويل على المرسل، وبعد التحويل ارفع الإيصال هنا.
          </div>
        )}
      </div>

      {!loggedIn && (
        <>
          <div className="field"><label htmlFor="dname">اسمك (اختياري)</label><input id="dname" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="field"><label htmlFor="dphone">رقم موبايلك (اختياري، للتواصل لو احتجنا)</label><input id="dphone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
        </>
      )}

      <div className="field">
        <label htmlFor="receipt">صورة الإيصال</label>
        <input id="receipt" type="file" accept="image/*" onChange={(e) => setReceipt(e.target.files?.[0] ?? null)} />
      </div>

      <button className="btn btn-primary" style={{ width: "100%" }} disabled={busy} onClick={() => submit(false)}>
        {busy ? "بيتسجل…" : "أكد التبرع وارفع الإيصال"}
      </button>
      {waselCase && (
        <button className="btn btn-ghost" style={{ width: "100%", marginTop: 10 }} disabled={busy} onClick={() => submit(true)}>
          أتممت الدفع بالفعل
        </button>
      )}
      <p style={{ fontSize: 14, color: "#5B6B70", marginTop: 12 }}>بعد التأكيد هتاخد كود متابعة على طول، حتى لو الحالة اكتملت قبل تبرعك.</p>
    </div>
  );
}
