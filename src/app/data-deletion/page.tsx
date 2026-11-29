import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = { title: "Data Deletion — Thiri AI Sales Agent" };

export default function DataDeletionPage() {
  return (
    <LegalPage title="User Data Deletion / အချက်အလက် ဖျက်ရန်" updated="2026-11-29">
      <p>You can ask for all data we hold about you (messages, name, contact details, orders) to be deleted.</p>
      <ol className="ml-5 list-decimal space-y-1">
        <li>Open the Facebook Page (Messenger) or Telegram bot you chatted with.</li>
        <li>Send the message: <b>DELETE MY DATA</b></li>
        <li>The business admin removes your conversation and profile within 30 days and confirms in the chat.</li>
      </ol>
      <p>If you removed the app from your Facebook settings, your data is deleted the same way on request.</p>
      <p>
        ဖျက်ပေးစေလိုပါက စကားပြောခဲ့သော Page / Telegram Bot သို့ <b>DELETE MY DATA</b> ဟု ပို့ပါ။ ရက် ၃၀ အတွင်း သင့် စကားဝိုင်းနှင့် အချက်အလက်များကို ဖျက်ပြီး
        Chat ထဲတွင် အကြောင်းပြန်ပါမည်။
      </p>
    </LegalPage>
  );
}
