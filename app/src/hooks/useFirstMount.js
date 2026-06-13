import { useEffect, useState } from "react";

const seen = new Set();

export const useSkeletonGate = (key, ms = 600) => {
  const wasSeen = typeof key === "string" && seen.has(key);
  const [ready, setReady] = useState(wasSeen);
  useEffect(() => {
    if (wasSeen) return;
    const id = setTimeout(() => {
      setReady(true);
      if (typeof key === "string") seen.add(key);
    }, ms);
    return () => clearTimeout(id);
  }, [ms, key, wasSeen]);
  return ready;
};
