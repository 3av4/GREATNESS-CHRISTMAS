import { NextResponse } from "next/server";
import webpush from "web-push";
import { eq, inArray, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { vapid, verifyMember } from "@/lib/push-server";
import { MEMBERS, SUPER_ID } from "@/lib/members";

export const dynamic = "force-dynamic";
const lastSend = new Map<string, number>();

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
  if (Date.now() - (lastSend.get(sender.id) ?? 0) < (isSuper ? 800 : 2500)) return NextResponse.json({ error: "slow down" }, { status: 429 });
  lastSend.set(sender.id, Date.now());

  const db = getDb();
  const keys = await vapid();
  webpush.setVapidDetails("mailto:admin@greatness-members.app", keys.publicKey, keys.privateKey);
  const rows = await db.select().from(pushSubscriptions).where(all ? ne(pushSubscriptions.memberId, sender.id) : inArray(pushSubscriptions.memberId, targets));
  const url = typeof body.url === "string" && body.url.startsWith("/") && !body.url.startsWith("//") ? body.url : "/";
  const payload = JSON.stringify({ title: String(body.title ?? "العظمة").slice(0, 80), body: String(body.body ?? "").slice(0, 160), url });
  let sent = 0;
  await Promise.all(
    rows
      .filter((r) => r.prefs?.[String(body.type)] !== false)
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
