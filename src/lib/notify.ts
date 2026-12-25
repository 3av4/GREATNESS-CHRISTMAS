"use client";
import { push, ref, serverTimestamp } from "firebase/database";
import { fbAuth, fbDb } from "./firebase";
import { SUPER_ID, memberEmail } from "./members";

export type NoticeType = "dm" | "mention" | "reply" | "reaction" | "news" | "event" | "update";

/** In-app notification (RTDB) + Web Push through our server. `targets` is member ids or "all". */
export async function notify(targets: string[] | "all", type: NoticeType, title: string, body: string, url: string) {
  const user = fbAuth().currentUser;
  if (!user || user.isAnonymous || user.email !== memberEmail(SUPER_ID)) return;
  const payload = { type, title: title.slice(0, 80), body: body.slice(0, 160), url, createdAt: serverTimestamp() };
  const db = fbDb();
  const writes = targets === "all"
    ? [push(ref(db, "announcements"), payload)]
    : targets.map((t) => push(ref(db, `notifications/${t}`), payload));
  await Promise.all(writes).catch(() => {});
  try {
    const idToken = await user.getIdToken();
    await fetch("/api/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken, targets, type, title: payload.title, body: payload.body, url }),
    });
  } catch { /* push is best-effort */ }
}

const b64 = (s: string) => Uint8Array.from(atob((s + "=".repeat((4 - (s.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

export async function enablePush(prefs: Record<string, boolean>) {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) throw new Error("unsupported");
  const user = fbAuth().currentUser;
  if (!user || user.isAnonymous) throw new Error("member-only");
  if ((await Notification.requestPermission()) !== "granted") throw new Error("denied");
  const reg = await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const res = await fetch("/api/push");
  if (!res.ok) throw new Error("server");
  const { publicKey } = await res.json();
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(publicKey) }));
  const save = await fetch("/api/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken: await user.getIdToken(), subscription: sub.toJSON(), prefs }),
  });
  if (!save.ok) throw new Error("server");
}
