import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { ensureSchema, getDb } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { vapid, verifyMember } from "@/lib/push-server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureSchema();
    return NextResponse.json({ publicKey: (await vapid()).publicKey });
  } catch {
    return NextResponse.json({ error: "push unavailable" }, { status: 503 });
  }
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const member = await verifyMember(body?.idToken);
  if (!member) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const sub = body?.subscription;
  if (typeof sub?.endpoint !== "string" || !sub.endpoint.startsWith("https://") || !sub.keys?.p256dh || !sub.keys?.auth) {
    return NextResponse.json({ error: "invalid subscription" }, { status: 400 });
  }
  const values = {
    endpoint: sub.endpoint,
    memberId: member.id,
    p256dh: String(sub.keys.p256dh),
    auth: String(sub.keys.auth),
    prefs: (body.prefs ?? {}) as Record<string, boolean>,
  };
  try {
    await ensureSchema();
    await getDb().insert(pushSubscriptions).values(values).onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: values });
  } catch {
    return NextResponse.json({ error: "storage unavailable" }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}

/**
 * Unsubscribing needs a signed-in member: the endpoint URL alone used to be enough, so anyone who
 * learned it could silently kill that device's notifications.
 */
export async function DELETE(req: Request) {
  const body = await req.json().catch(() => null);
  const member = await verifyMember(body?.idToken);
  if (!member) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (typeof body?.endpoint === "string") {
    try {
      await ensureSchema();
      await getDb().delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, body.endpoint));
    } catch {
      return NextResponse.json({ error: "storage unavailable" }, { status: 503 });
    }
  }
  return NextResponse.json({ ok: true });
}
