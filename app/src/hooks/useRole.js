import { useSyncExternalStore } from "react";

const KEY = "ia.role";
const listeners = new Set();
const subscribe = (cb) => { listeners.add(cb); return () => listeners.delete(cb); };
const getSnapshot = () => {
  try { return localStorage.getItem(KEY) || "developer"; } catch { return "developer"; }
};
const getServer = () => "developer";

export const useRole = () => useSyncExternalStore(subscribe, getSnapshot, getServer);

export const setRole = (role) => {
  try { localStorage.setItem(KEY, role); } catch {}
  listeners.forEach((cb) => cb());
};
