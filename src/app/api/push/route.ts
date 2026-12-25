import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { vapid, verifyMember } from "@/lib/push-server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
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
    await getDb().insert(pushSubscriptions).values(values).onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: values });
  } catch {
    return NextResponse.json({ error: "storage unavailable" }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}

// The endpoint URL is an unguessable capability held only by the subscribing browser.
export async function DELETE(req: Request) {
  const body = await req.json().catch(() => null);
  if (typeof body?.endpoint === "string") {
    try {
      await getDb().delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, body.endpoint));
    } catch {
      return NextResponse.json({ error: "storage unavailable" }, { status: 503 });
    }
  }
  return NextResponse.json({ ok: true });
}
