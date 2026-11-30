import { after } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { channels, platformSettings, tenants, type Channel, type Tenant } from "@/db/schema";
import { scanMessengerChannel } from "@/lib/agent/backlog";
import { tenantServing } from "@/lib/agent/engine";
import { tick } from "@/lib/agent/jobs";
import { messengerDoctor } from "@/lib/channels/messenger-doctor";
import { notifyAdmins, notifySuperAdmin } from "@/lib/notify";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * n8n bridge (Polling Bridge). n8n calls this every minute; Thiri reads the Page inbox with the token it
 * already stores, imports new customer messages and answers them itself (countdown, memory, orders…).
 *
 *   POST /api/integrations/n8n   Authorization: Bearer <N8N_BRIDGE_KEY>
 *   { "action": "poll",   "pageId": "…" }                      → { ok, imported, answered, manual, error? }
 *   { "action": "health", "pageId": "…" }                      → { ok, problems[], steps[] }
 *   { "action": "alert",  "pageId": "…", "message": "…", "source": "…" } → notifies the business admins (de-duplicated)
 */

function authorized(req: Request) {
  const want = (process.env.N8N_BRIDGE_KEY ?? "").trim();
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!want || got.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

async function channelFor(pageId: string): Promise<{ ch: Channel; tenant: Tenant } | null> {
  const [ch] = await db.select().from(channels).where(and(eq(channels.type, "messenger"), eq(channels.externalId, pageId))).limit(1);
  if (!ch) return null;
  const [tenant] = await db.select().from(tenants).where(eq(tenants.id, ch.tenantId)).limit(1);
  return tenant ? { ch, tenant } : null;
}

/** Sends an alert to the business admins, at most once per 30 minutes for the same problem. */
async function alertOnce(ch: Channel, tenant: Tenant, message: string, source: string) {
  const key = `${source}:${message}`.slice(0, 300);
  const prev = ch.meta.lastBridgeAlert;
  if (prev && prev.key === key && Date.now() - new Date(prev.at).getTime() < 30 * 60_000) return { sent: false, deduplicated: true };
  await db
    .update(channels)
    .set({ meta: sql`${channels.meta} || ${JSON.stringify({ lastBridgeAlert: { key, at: new Date().toISOString() } })}::jsonb` })
    .where(eq(channels.id, ch.id));
  const text = `⚠️ n8n Messenger Bridge (${ch.name})\n${source ? `${source}: ` : ""}${message}\n\nDashboard → Channels → “🩺 Webhook စစ်ပြီး ပြင်မည်” နဲ့ စစ်ပါ။`;
  const delivered = await notifyAdmins(tenant, "info", { text });
  if (!delivered) await notifySuperAdmin(`[${tenant.name}] ${text}`);
  return { sent: true, deduplicated: false };
}

export async function POST(req: Request) {
  if (!authorized(req)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { action?: string; pageId?: string; message?: string; source?: string };
  const found = body.pageId ? await channelFor(String(body.pageId)) : null;
  if (!found) {
    const error = `Messenger page ${body.pageId ?? "?"} is not connected in Thiri`;
    // Nobody owns a missing Page, so tell the Super Admin — at most once every 30 minutes.
    const claimed = await db
      .update(platformSettings)
      .set({ lastBridgeAlertAt: new Date() })
      .where(and(eq(platformSettings.id, 1), or(isNull(platformSettings.lastBridgeAlertAt), lt(platformSettings.lastBridgeAlertAt, new Date(Date.now() - 30 * 60_000)))))
      .returning({ id: platformSettings.id });
    if (claimed.length) {
      await notifySuperAdmin(
        `⚠️ n8n Messenger Bridge: Page ${body.pageId ?? "?"} ကို Thiri မှာ ချိတ်ထားခြင်း မရှိတော့ပါ (ဖြုတ်ထား)။ Customer စာတွေ မဖြေနိုင်သေးပါ — Dashboard → Channels မှာ Page Access Token နဲ့ ပြန်ချိတ်ပါ။`,
      ).catch((e) => console.error("super admin alert failed", e));
    }
    return Response.json({ ok: false, error }, { status: 404 });
  }
  const { ch, tenant } = found;
  const at = new Date().toISOString();
  await db
    .update(channels)
    .set({ meta: sql`${channels.meta} || ${JSON.stringify({ lastBridgeAt: at })}::jsonb` })
    .where(eq(channels.id, ch.id));

  if (body.action === "poll") {
    if (!ch.active) return Response.json({ ok: true, skipped: "channel is switched off in Thiri", imported: 0, answered: 0, manual: 0 });
    if (!(await tenantServing(tenant))) return Response.json({ ok: true, skipped: "bot is paused / subscription expired", imported: 0, answered: 0, manual: 0 });
    const r = await scanMessengerChannel(tenant, ch, { auto: true, maxAnswer: 8 });
    // Also run Thiri's background jobs (unanswered sweeper, follow-ups, reminders…) — n8n doubles as the scheduler.
    after(() => tick().catch((e) => console.error("tick from n8n", e)));
    return Response.json({ ok: !r.error, ...r, page: ch.name, pageId: ch.externalId });
  }

  if (body.action === "health") {
    const report = await messengerDoctor(ch, false);
    // With the Polling Bridge, webhook push isn't required — only problems that stop polling/sending count.
    const blocking = report.steps.filter((s) => !s.ok && (s.title === "Page Access Token" ? !/pages_manage_metadata$/.test(s.detail) : s.title === "App Secret"));
    const lastScanError = ch.meta.lastScan?.error;
    const problems = [...blocking.map((s) => `${s.title}: ${s.detail}`), ...(lastScanError ? [`Inbox ဖတ်မရ: ${lastScanError}`] : [])];
    return Response.json({ ok: problems.length === 0, problems, lastScan: ch.meta.lastScan ?? null, steps: report.steps });
  }

  if (body.action === "alert") {
    const message = (body.message ?? "").toString().slice(0, 1500) || "unknown error";
    return Response.json({ ok: true, ...(await alertOnce(ch, tenant, message, (body.source ?? "n8n").toString().slice(0, 80))) });
  }

  return Response.json({ ok: false, error: "unknown action (use poll | health | alert)" }, { status: 400 });
}
