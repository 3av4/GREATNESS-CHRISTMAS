import webpush from "web-push";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { appSecrets } from "@/db/schema";
import { memberByEmail } from "./members";

const API_KEY = "AIzaSyDWZjghrE4srrJCLINdsjdKlpOzPwFbNMg"; // public Firebase web key

/** VAPID keys come from env when provided, otherwise generated once and stored in Postgres. */
export async function vapid() {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  }
  const db = getDb();
  const read = async () => (await db.select().from(appSecrets).where(eq(appSecrets.key, "vapid")))[0];
  let row = await read();
  if (!row) {
    await db.insert(appSecrets).values({ key: "vapid", value: JSON.stringify(webpush.generateVAPIDKeys()) }).onConflictDoNothing();
    row = await read();
  }
  return JSON.parse(row.value) as { publicKey: string; privateKey: string };
}

/** Verifies a Firebase ID token with Google and maps it to a roster member. */
export async function verifyMember(idToken: unknown) {
  if (typeof idToken !== "string" || idToken.length > 5000) return null;
  const host = process.env.NEXT_PUBLIC_FIREBASE_EMULATOR === "1" ? "http://127.0.0.1:9099/identitytoolkit.googleapis.com" : "https://identitytoolkit.googleapis.com";
  const res = await fetch(`${host}/v1/accounts:lookup?key=${API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
    cache: "no-store",
  }).catch(() => null);
  if (!res?.ok) return null;
  const data = (await res.json().catch(() => null)) as { users?: { email?: string }[] } | null;
  return memberByEmail(data?.users?.[0]?.email);
}
