"use client";
import { getApps, initializeApp } from "firebase/app";
import { browserLocalPersistence, connectAuthEmulator, getAuth, setPersistence, signInAnonymously, type Auth } from "firebase/auth";
import { connectDatabaseEmulator, getDatabase, type Database } from "firebase/database";

// Firebase web config is a public client identifier; access control lives in database.rules.json.
const firebaseConfig = {
  apiKey: "AIzaSyDWZjghrE4srrJCLINdsjdKlpOzPwFbNMg",
  authDomain: "greatness-a0e85.firebaseapp.com",
  databaseURL: "https://greatness-a0e85-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "greatness-a0e85",
  storageBucket: "greatness-a0e85.firebasestorage.app",
  messagingSenderId: "986049402276",
  appId: "1:986049402276:web:72e09be078b84efe4cdd31",
  measurementId: "G-NH2B72KYCC",
};

// Local testing only: `firebase emulators:start` + NEXT_PUBLIC_FIREBASE_EMULATOR=1 at build time.
const EMULATOR = process.env.NEXT_PUBLIC_FIREBASE_EMULATOR === "1";

let _auth: Auth | null = null;
let _db: Database | null = null;

const app = () => getApps()[0] ?? initializeApp(firebaseConfig);

export function fbAuth() {
  if (!_auth) {
    _auth = getAuth(app());
    if (EMULATOR) connectAuthEmulator(_auth, "http://127.0.0.1:9099", { disableWarnings: true });
    setPersistence(_auth, browserLocalPersistence).catch(() => {});
  }
  return _auth;
}

export function fbDb() {
  if (!_db) {
    _db = getDatabase(app());
    if (EMULATOR) connectDatabaseEmulator(_db, "127.0.0.1", 9000);
  }
  return _db;
}

/** Guests get an anonymous session only when they actually write (public chat). */
export async function ensureAuth() {
  const auth = fbAuth();
  await auth.authStateReady();
  if (!auth.currentUser) await signInAnonymously(auth);
  return auth.currentUser!;
}

export async function initAnalytics() {
  try {
    const { getAnalytics, isSupported } = await import("firebase/analytics");
    if (await isSupported()) getAnalytics(app());
  } catch {
    /* analytics is optional */
  }
}
