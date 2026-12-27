"use client";
import { push, ref, serverTimestamp } from "firebase/database";
import { fbAuth, fbDb } from "./firebase";
import { MEMBERS, SUPER_ID, memberByEmail } from "./members";

export type NoticeType = "chat" | "dm" | "mention" | "reply" | "reaction" | "news" | "event" | "update";

/**
 * In-app notification (RTDB) + Web Push through our server. `targets` is member ids or "all".
 *
 * Any signed-in member may notify a specific *other* member (that is how a chat message reaches the
 * recipient's bell and phone); only the super admin may broadcast to everyone.
 */
export async function notify(targets: string[] | "all", type: NoticeType, title: string, body: string, url: string, opts: { push?: boolean } = {}) {
  const user = fbAuth().currentUser;
  if (!user || user.isAnonymous) return;
  const me = memberByEmail(user.email);
  const isSuper = me?.id === SUPER_ID;
  if (targets === "all" && !isSuper) return;
  const list = targets === "all" ? [] : Array.from(new Set(targets.filter((t) => t !== me?.id && MEMBERS.some((m) => m.id === t))));
  if (targets !== "all" && !list.length) return;
  const payload = { type, title: title.slice(0, 80), body: body.slice(0, 160), url, from: me?.id ?? null, createdAt: serverTimestamp() };
  const db = fbDb();
  const writes = targets === "all"
    ? [push(ref(db, "announcements"), payload)]
    : list.map((t) => push(ref(db, `notifications/${t}`), payload));
  await Promise.all(writes).catch(() => {});
  // a busy public channel used to ring every phone once per message; those notices stay in the
  // bell and only the personal ones (dm / mention / reply / reaction) reach the phone.
  if (opts.push === false) return;
  try {
    const idToken = await user.getIdToken();
    await fetch("/api/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken, targets: targets === "all" ? "all" : list, type, title: payload.title, body: payload.body, url }),
    });
  } catch { /* push is best-effort */ }
}

const b64 = (s: string) => Uint8Array.from(atob((s + "=".repeat((4 - (s.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/**
 * The push server keeps its own copy of the notification categories; toggling them in Settings
 * used to change only the bell, so a muted category kept ringing on the phone. This syncs the
 * saved subscription (when there is one) with the current preferences.
 */
export async function syncPushPrefs(prefs: Record<string, boolean>) {
  try {
    if (!("serviceWorker" in navigator) || typeof Notification === "undefined") return;
    if (Notification.permission !== "granted") return;
    const user = fbAuth().currentUser;
    if (!user || user.isAnonymous) return;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await fetch("/api/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: await user.getIdToken(), subscription: sub.toJSON(), prefs }),
    });
  } catch { /* push is optional */ }
}

/** Unsubscribes this browser and tells the server to forget the endpoint (token required). */
export async function disablePush() {
  const reg = await navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  const user = fbAuth().currentUser;
  const idToken = await user?.getIdToken().catch(() => null);
  await fetch("/api/push", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: sub.endpoint, idToken }),
  }).catch(() => {});
  await sub.unsubscribe();
}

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
