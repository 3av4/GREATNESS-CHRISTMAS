"use client";
import { useEffect, useRef, useState } from "react";
import { onValue, ref, query, limitToLast } from "firebase/database";
import { fbDb } from "./firebase";
import { useApp } from "@/components/AppProvider";

/** Live value of a Realtime Database path. `undefined` = loading, `null` = empty. */
export function useValue<T>(path: string | null, last?: number) {
  const [data, setData] = useState<T | null | undefined>(undefined);
  const [error, setError] = useState(false);
  const { user, reportDbError } = useApp();
  const uid = user?.uid;
  // Only clear the shown data when the path itself changes. Signing in flips `uid` and
  // re-subscribes every path at once; blanking them all made the whole page flash.
  const key = `${path ?? ""}|${last ?? ""}`;
  const shownKey = useRef<string | null>(null);
  useEffect(() => {
    // Only a *different path* blanks the view. Growing `last` (loading older messages) must keep
    // what is already on screen, otherwise the chat flashes empty while the query re-subscribes.
    if (shownKey.current !== (path ?? "")) {
      shownKey.current = path ?? "";
      setData(undefined);
      setError(false);
    }
    if (!path) return;
    const r = ref(fbDb(), path);
    const timer = setTimeout(() => setData((d) => (d === undefined ? null : d)), 7000);
    const off = onValue(
      last ? query(r, limitToLast(last)) : r,
      (s) => setData((s.val() as T) ?? null),
      (e) => { setError(true); setData(null); reportDbError(e); },
    );
    return () => { clearTimeout(timer); off(); };
  }, [key, path, last, uid, reportDbError]);
  return { data, error };
}

export const entries = <T>(v: Record<string, T> | null | undefined) =>
  Object.entries(v ?? {}).map(([id, x]) => ({ ...(x as T), id }));
