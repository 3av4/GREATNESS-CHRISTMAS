import { NextResponse } from "next/server";
import webpush from "web-push";
import { eq, inArray, ne } from "drizzle-orm";
import { ensureSchema, getDb } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { vapid, verifyMember } from "@/lib/push-server";
import { MEMBERS, SUPER_ID } from "@/lib/members";

export const dynamic = "force-dynamic";
/**
 * Per-instance throttle. It is only a speed bump (Vercel starts fresh instances), so the real
 * limits live in the database rules; this keeps one member from turning a single tab into a
 * notification firehose within the same instance.
 */
const lastSend = new Map<string, number>();
const TYPES = new Set(["chat", "dm", "mention", "reply", "reaction", "news", "event", "update"]);

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const sender = await verifyMember(body?.idToken);
  if (!sender) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!process.env.DATABASE_URL) return NextResponse.json({ error: "storage unavailable" }, { status: 503 });
  const isSuper = sender.id === SUPER_ID;
  // members may notify specific other members (chat/DM), only the super admin may broadcast
  if (body.targets === "all" && !isSuper) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const all = body.targets === "all" && isSuper;
  const targets: string[] = all || !Array.isArray(body.targets)
    ? []
    : Array.from(new Set<string>(body.targets.filter((t: unknown): t is string => typeof t === "string" && MEMBERS.some((m) => m.id === t) && t !== sender.id)));
  if (!all && !targets.length) return NextResponse.json({ sent: 0 });
  const type = TYPES.has(String(body.type)) ? String(body.type) : "update";
  // a member may only push the personal kinds; "news/event/update" are broadcasts (super only)
  if (!isSuper && (type === "news" || type === "event" || type === "update")) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const key = `${sender.id}:${type}`;
  if (Date.now() - (lastSend.get(key) ?? 0) < (isSuper ? 800 : 2500)) return NextResponse.json({ error: "slow down" }, { status: 429 });
  if (lastSend.size > 500) lastSend.clear();
  lastSend.set(key, Date.now());

  await ensureSchema();
  const db = getDb();
  const keys = await vapid();
  webpush.setVapidDetails("mailto:admin@greatness-members.app", keys.publicKey, keys.privateKey);
  const rows = await db.select().from(pushSubscriptions).where(all ? ne(pushSubscriptions.memberId, sender.id) : inArray(pushSubscriptions.memberId, targets));
  if (!rows.length) return NextResponse.json({ sent: 0 });
  const url = typeof body.url === "string" && body.url.startsWith("/") && !body.url.startsWith("//") ? body.url : "/";
  const payload = JSON.stringify({ type, title: String(body.title ?? "العظمة").slice(0, 80), body: String(body.body ?? "").slice(0, 160), url });
  let sent = 0;
  await Promise.all(
    rows
      .filter((r) => r.prefs?.[type] !== false)
      .map(async (r) => {
        try {
          await webpush.sendNotification({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }, payload);
          sent++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, r.endpoint));
        }
      }),
  );
  return NextResponse.json({ sent });
}
