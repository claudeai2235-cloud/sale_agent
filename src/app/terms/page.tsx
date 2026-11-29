import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = { title: "Terms of Service — Thiri AI Sales Agent" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service / ဝန်ဆောင်မှု စည်းကမ်းချက်များ" updated="2026-11-29">
      <p>By messaging a business that uses Thiri, you agree to these terms.</p>
      <ul>
        <li>Replies may be written by an AI assistant on behalf of the business. A human admin can join the conversation at any time.</li>
        <li>Prices, products, schedules and policies are set by the business. If an AI answer conflicts with the business&apos;s confirmation, the business&apos;s confirmation applies.</li>
        <li>Orders are confirmed only after the business verifies payment.</li>
        <li>Do not send unlawful, abusive or spam content.</li>
        <li>Your data is handled as described in our <a className="text-blue-600 underline" href="/privacy">Privacy Policy</a>.</li>
      </ul>
      <p>
        Thiri ဖြင့် ဖြေကြားသော စာများကို AI က လုပ်ငန်းကိုယ်စား ရေးနိုင်ပြီး လိုအပ်ပါက Admin လူသား ဝင်ဖြေပါမည်။ စျေးနှုန်း၊ အတန်းရက်၊ မူဝါဒများကို လုပ်ငန်းက သတ်မှတ်ပြီး
        ငွေလွှဲ အတည်ပြုပြီးမှ Order အတည်ဖြစ်ပါသည်။
      </p>
    </LegalPage>
  );
}
