import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { channels, type Channel } from "@/db/schema";
import { decrypt } from "@/lib/crypto";
import { appUrl } from "@/lib/notify";

/**
 * "Why don't Messenger messages arrive?" — checks every link in the chain Meta → our webhook
 * and repairs what can be repaired with the tokens we have:
 *   page token valid & from which app → App Secret matches that app → app webhook (object=page)
 *   points at us with the "messages" field → Page subscribed to that app → events actually arriving.
 */

export type DoctorStep = { ok: boolean; title: string; detail: string; fixed?: boolean };
export type DoctorReport = { at: string; ok: boolean; appId?: string; appName?: string; steps: DoctorStep[]; next: string[] };

const GRAPH = () => `https://graph.facebook.com/${process.env.GRAPH_API_VERSION || "v23.0"}`;
const FIELDS = "messages,messaging_postbacks,message_echoes";

async function graph<T>(path: string, params: Record<string, string>, method: "GET" | "POST" = "GET"): Promise<{ data?: T; error?: string }> {
  try {
    const body = new URLSearchParams(params);
    const res = await fetch(method === "GET" ? `${GRAPH()}/${path}?${body}` : `${GRAPH()}/${path}`, {
      method,
      headers: method === "POST" ? { "content-type": "application/x-www-form-urlencoded" } : undefined,
      body: method === "POST" ? body : undefined,
    });
    const json = (await res.json().catch(() => ({}))) as T & { error?: { message?: string; code?: number } };
    if (!res.ok || json.error) return { error: `${json.error?.message ?? `HTTP ${res.status}`}${json.error?.code ? ` (#${json.error.code})` : ""}` };
    return { data: json };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function messengerDoctor(ch: Channel, fix: boolean): Promise<DoctorReport> {
  const steps: DoctorStep[] = [];
  const next: string[] = [];
  const token = decrypt(ch.token);
  // MESSENGER_CALLBACK_URL lets Meta deliver webhooks through a relay (e.g. the n8n webhook) that forwards to Thiri.
  const callback = process.env.MESSENGER_CALLBACK_URL?.trim() || `${appUrl()}/api/webhooks/messenger`;
  const secret = process.env.META_APP_SECRET ?? "";
  const verifyToken = process.env.META_VERIFY_TOKEN ?? "";

  // 1) Page token
  type Dbg = { data: { app_id: string; application?: string; type?: string; is_valid: boolean; profile_id?: string; scopes?: string[]; error?: { message: string } } };
  const dbg = await graph<Dbg>("debug_token", { input_token: token, access_token: token });
  const d = dbg.data?.data;
  if (!d || !d.is_valid) {
    steps.push({ ok: false, title: "Page Access Token", detail: `Token မမှန်/သက်တမ်းကုန် — ${d?.error?.message ?? dbg.error ?? "unknown"}` });
    next.push("Meta Developer → App → Messenger → API Setup မှာ Page Access Token အသစ် Generate လုပ်ပြီး Channels စာမျက်နှာမှာ ပြန်ချိတ်ပါ");
    return finish(ch, { steps, next });
  }
  const appId = d.app_id;
  const scopes = d.scopes ?? [];
  const missingScopes = ["pages_messaging", "pages_manage_metadata"].filter((x) => !scopes.includes(x));
  steps.push({
    ok: d.type === "PAGE" && missingScopes.length === 0 && (!d.profile_id || d.profile_id === ch.externalId),
    title: "Page Access Token",
    detail: `App: ${d.application ?? "?"} (ID ${appId}) · Type: ${d.type ?? "?"}${d.profile_id && d.profile_id !== ch.externalId ? ` · ⚠️ တခြား Page (${d.profile_id}) ရဲ့ Token ဖြစ်နေ` : ""}${missingScopes.length ? ` · လိုနေတဲ့ ခွင့်ပြုချက်: ${missingScopes.join(", ")}` : " · ခွင့်ပြုချက် ပြည့်စုံ"}`,
  });
  if (d.type && d.type !== "PAGE") next.push("User Token မဟုတ်ဘဲ Page Access Token (Messenger → API Setup → Generate token) ကို သုံးပါ");
  if (missingScopes.length) next.push(`Token ထုတ်တဲ့အခါ ${missingScopes.join(", ")} ခွင့်ပြုချက်ကို ရွေးပေးပါ`);
  const envAppId = process.env.META_APP_ID?.trim();
  if (envAppId && envAppId !== appId) {
    steps.push({ ok: false, title: "App ကိုက်ညီမှု", detail: `Token က App ${appId} ကနေ ထုတ်ထားပေမယ့် META_APP_ID က ${envAppId} ဖြစ်နေ` });
  }

  // 2) App Secret must belong to the token's app — otherwise every webhook fails the signature check (401).
  const appToken = `${appId}|${secret}`;
  const app = secret ? await graph<{ id: string; name: string }>(appId, { fields: "id,name", access_token: appToken }) : { error: "META_APP_SECRET မထည့်ရသေး" };
  if (app.error) {
    steps.push({ ok: false, title: "App Secret", detail: `META_APP_SECRET က App ${appId} နဲ့ မကိုက်ပါ — ${app.error}။ ဒါကြောင့် Meta ပို့တဲ့ Webhook တိုင်း Signature စစ်ရာမှာ ကျပြီး စာမဝင်ပါ` });
    next.push(`App ${appId} (${d.application ?? ""}) → App Settings → Basic → App Secret ကို Vercel ရဲ့ META_APP_SECRET မှာ ထည့်ပြီး Redeploy လုပ်ပါ`);
    return finish(ch, { steps, next, appId, appName: d.application });
  }
  steps.push({ ok: true, title: "App Secret", detail: `META_APP_SECRET က App “${app.data!.name}” နဲ့ ကိုက်ပါတယ်` });

  // 3) App-level webhook subscription (object=page)
  type Sub = { data: { object: string; callback_url: string; active: boolean; fields: { name: string }[] }[] };
  const subs = await graph<Sub>(`${appId}/subscriptions`, { access_token: appToken });
  const pageSub = subs.data?.data.find((s) => s.object === "page");
  const subOk = !!pageSub && pageSub.active && pageSub.callback_url === callback && pageSub.fields.some((f) => f.name === "messages");
  if (subOk) {
    steps.push({ ok: true, title: "App Webhook", detail: `Callback ${callback} · fields: ${pageSub!.fields.map((f) => f.name).join(", ")}` });
  } else {
    const was = pageSub ? `လက်ရှိ: ${pageSub.callback_url} · ${pageSub.active ? "active" : "inactive"} · ${pageSub.fields.map((f) => f.name).join(", ") || "field မရှိ"}` : subs.error ?? "Page webhook မသတ်မှတ်ရသေး";
    if (fix && verifyToken) {
      const r = await graph<{ success: boolean }>(
        `${appId}/subscriptions`,
        { object: "page", callback_url: callback, verify_token: verifyToken, fields: FIELDS, include_values: "true", access_token: appToken },
        "POST",
      );
      steps.push({
        ok: !r.error,
        fixed: !r.error,
        title: "App Webhook",
        detail: r.error ? `ပြင်မရပါ — ${r.error} (${was})` : `✅ ပြင်ပြီး — Callback ${callback} + ${FIELDS} (အရင်က ${was})`,
      });
      if (r.error) next.push(`Meta Developer → App → Messenger → Webhooks မှာ Callback URL “${callback}” နဲ့ Verify Token ထည့်ပြီး “messages” field ကို Subscribe လုပ်ပါ`);
    } else {
      steps.push({ ok: false, title: "App Webhook", detail: was });
    }
  }

  // 4) The Page must be subscribed to THIS app with the "messages" field.
  type PageApps = { data: { id: string; name?: string; subscribed_fields?: string[] }[] };
  const pa = await graph<PageApps>(`${ch.externalId}/subscribed_apps`, { access_token: token });
  const mine = pa.data?.data.find((a) => a.id === appId);
  const paOk = !!mine && (mine.subscribed_fields ?? []).includes("messages");
  if (paOk) {
    steps.push({ ok: true, title: "Page ↔ App Subscribe", detail: `Page က App ကို subscribe လုပ်ထား (${mine!.subscribed_fields!.join(", ")})` });
  } else {
    const was = pa.error ?? (mine ? `fields: ${(mine.subscribed_fields ?? []).join(", ") || "မရှိ"}` : `App မပါ (${(pa.data?.data ?? []).map((a) => a.name ?? a.id).join(", ") || "ဘာ App မှ မရှိ"})`);
    if (fix) {
      const r = await graph<{ success: boolean }>("me/subscribed_apps", { subscribed_fields: FIELDS, access_token: token }, "POST");
      steps.push({ ok: !r.error, fixed: !r.error, title: "Page ↔ App Subscribe", detail: r.error ? `ပြင်မရပါ — ${r.error} (${was})` : `✅ ပြင်ပြီး — Page ကို App နဲ့ subscribe လုပ်ပြီး (အရင်က ${was})` });
      if (r.error) next.push("Token မှာ pages_manage_metadata ခွင့်ပြုချက် ပါအောင် ပြန်ထုတ်ပါ");
    } else steps.push({ ok: false, title: "Page ↔ App Subscribe", detail: was });
  }

  // 5) Are events actually arriving / failing the signature?
  const fresh = (await db.select().from(channels).where(eq(channels.id, ch.id)).limit(1))[0] ?? ch;
  const lastOk = fresh.meta.lastWebhookAt;
  const lastBad = fresh.meta.lastBadSignatureAt;
  if (lastBad && (!lastOk || lastBad > lastOk)) {
    steps.push({ ok: false, title: "Webhook Signature", detail: `နောက်ဆုံး Webhook (${lastBad}) က Signature မကိုက်လို့ ပယ်ခံရ — App Secret ပြန်စစ်ပါ` });
  }
  steps.push({
    ok: !!lastOk,
    title: "Webhook ရောက်မှု",
    detail: lastOk ? `နောက်ဆုံး ရောက်ချိန်: ${lastOk}` : "ဒီ Page အတွက် Webhook တစ်ခါမှ မရောက်သေးပါ",
  });
  next.push(
    "Meta App က Development mode မှာဆိုရင် App မှာ Role (Admin/Developer/Tester) ရှိသူတွေရဲ့ စာပဲ Webhook ရောက်ပါတယ်။ Customer အားလုံးအတွက် App Dashboard → App Mode ကို Live လုပ်ပြီး pages_messaging ကို Advanced Access (App Review) ယူပါ",
  );
  return finish(ch, { steps, next, appId, appName: app.data?.name ?? d.application });
}

async function finish(ch: Channel, r: Omit<DoctorReport, "at" | "ok">): Promise<DoctorReport> {
  const report: DoctorReport = { at: new Date().toISOString(), ok: r.steps.every((s) => s.ok), ...r };
  await db
    .update(channels)
    .set({ meta: sql`${channels.meta} || ${JSON.stringify({ lastDoctor: report })}::jsonb` })
    .where(eq(channels.id, ch.id));
  return report;
}
