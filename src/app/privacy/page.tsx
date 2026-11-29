import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";

export const metadata: Metadata = { title: "Privacy Policy — Thiri AI Sales Agent" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy / ကိုယ်ရေးအချက်အလက် မူဝါဒ" updated="2026-11-29">
      <p>
        Thiri is an AI customer-service and sales assistant that businesses connect to their Facebook Page (Messenger) and Telegram. This policy
        explains what we collect when you message a business that uses Thiri, and how it is used.
      </p>
      <h2>What we collect</h2>
      <ul>
        <li>Messages, photos and files you send to the business&apos;s Page or bot, and the replies sent to you.</li>
        <li>Your name and Messenger/Telegram ID as provided by the platform.</li>
        <li>Details you choose to share to place an order (name, phone, email, address) and payment screenshots.</li>
      </ul>
      <h2>How we use it</h2>
      <ul>
        <li>To answer your questions, take your order and send order/payment updates.</li>
        <li>To let the business&apos;s staff see the conversation and help you.</li>
        <li>To improve the answers the assistant gives for that business. We do not sell your data or use it for advertising.</li>
      </ul>
      <h2>Sharing</h2>
      <p>
        Your data is visible only to the business you messaged and its admins. Messages are processed by our hosting provider (Vercel), database
        (Neon) and AI provider (Google Gemini) solely to generate replies.
      </p>
      <h2>Retention and deletion</h2>
      <p>
        Conversation data is kept while the business uses the service. You can ask for your data to be deleted at any time — see{" "}
        <a className="text-blue-600 underline" href="/data-deletion">Data Deletion</a>.
      </p>
      <h2>မြန်မာဘာသာ အကျဉ်း</h2>
      <p>
        Thiri သည် လုပ်ငန်းများ၏ Facebook Page နှင့် Telegram တွင် Customer မေးခွန်းဖြေ၊ Order လက်ခံပေးသော AI ဖြစ်သည်။ သင်ပို့သော စာ၊ ပုံ၊ အမည်၊ ဖုန်း၊ လိပ်စာ စသည်တို့ကို
        မေးခွန်းဖြေရန်နှင့် Order ဆောင်ရွက်ရန်သာ အသုံးပြုပြီး ထိုလုပ်ငန်းမှလွဲ၍ အခြားသူထံ မရောင်းချ၊ မမျှဝေပါ။ သင့်အချက်အလက် ဖျက်ပေးစေလိုပါက Page သို့ “DELETE MY DATA”
        ဟု စာပို့နိုင်ပါသည်။
      </p>
      <h2>Contact</h2>
      <p>Send a message to the business&apos;s Facebook Page or Telegram bot you were talking to.</p>
    </LegalPage>
  );
}
