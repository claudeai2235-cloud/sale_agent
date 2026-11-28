import { eq } from "drizzle-orm";
import { db } from "@/db";
import { channels } from "@/db/schema";
import { messengerDoctor } from "@/lib/channels/messenger-doctor";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Diagnoses (and with `&fix=1` repairs) Messenger webhook delivery for every connected Page.
 * Protected with `?key=<CRON_SECRET>`. Never returns tokens or secrets.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const secret = (process.env.CRON_SECRET ?? "").trim();
  if (!secret || url.searchParams.get("key")?.trim() !== secret) return Response.json({ ok: false, error: "wrong key" }, { status: 403 });
  const fix = url.searchParams.get("fix") === "1";
  const list = await db.select().from(channels).where(eq(channels.type, "messenger"));
  const out = [];
  for (const ch of list) out.push({ page: ch.name, pageId: ch.externalId, active: ch.active, report: await messengerDoctor(ch, fix) });
  return Response.json({ ok: true, fix, channels: out }, { headers: { "cache-control": "no-store" } });
}
