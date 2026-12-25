"use client";
import { useEffect, useState } from "react";
import { onValue, ref, query, limitToLast } from "firebase/database";
import { fbDb } from "./firebase";
import { useApp } from "@/components/AppProvider";

/** Live value of a Realtime Database path. `undefined` = loading, `null` = empty. */
export function useValue<T>(path: string | null, last?: number) {
  const [data, setData] = useState<T | null | undefined>(undefined);
  const [error, setError] = useState(false);
  const { user, reportDbError } = useApp();
  const uid = user?.uid;
  useEffect(() => {
    setData(undefined);
    setError(false);
    if (!path) return;
    const r = ref(fbDb(), path);
    const timer = setTimeout(() => setData((d) => (d === undefined ? null : d)), 7000);
    const off = onValue(
      last ? query(r, limitToLast(last)) : r,
      (s) => setData((s.val() as T) ?? null),
      (e) => { setError(true); setData(null); reportDbError(e); },
    );
    return () => { clearTimeout(timer); off(); };
  }, [path, last, uid, reportDbError]);
  return { data, error };
}

export const entries = <T>(v: Record<string, T> | null | undefined) =>
  Object.entries(v ?? {}).map(([id, x]) => ({ ...(x as T), id }));
