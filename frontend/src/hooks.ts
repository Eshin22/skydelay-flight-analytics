import { useEffect, useState } from "react";
export function useFetch<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null); const [error, setError] = useState(""); const [loading, setLoading] = useState(true);
  useEffect(() => { let live = true; setLoading(true); setError("");
    fn().then(d => live && setData(d)).catch(e => live && setError(e.message)).finally(() => live && setLoading(false));
    return () => { live = false; }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { data, error, loading };
}
export const fmt = (n: number | string) => Number(n).toLocaleString();
export const pct = (n: number | string) => `${Number(n).toFixed(1)}%`;
export const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? "a" : "p"}`;
export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
