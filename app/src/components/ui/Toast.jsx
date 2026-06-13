import { useEffect, useState } from "react";

const listeners = new Set();
let counter = 0;

export const toast = (message, opts = {}) => {
  const id = ++counter;
  const t = { id, message, type: opts.type || "info", duration: opts.duration || 3600 };
  listeners.forEach((cb) => cb({ type: "add", toast: t }));
  setTimeout(() => {
    listeners.forEach((cb) => cb({ type: "dismiss", id }));
  }, t.duration);
  return id;
};
toast.success = (m, o) => toast(m, { ...o, type: "success" });
toast.error = (m, o) => toast(m, { ...o, type: "error" });
toast.info = (m, o) => toast(m, { ...o, type: "info" });

export const ToastContainer = () => {
  const [items, setItems] = useState([]);

  useEffect(() => {
    const handler = (e) => {
      if (e.type === "add") {
        setItems((arr) => [...arr, { ...e.toast, leaving: false }]);
      } else if (e.type === "dismiss") {
        setItems((arr) => arr.map((t) => (t.id === e.id ? { ...t, leaving: true } : t)));
        setTimeout(() => {
          setItems((arr) => arr.filter((t) => t.id !== e.id));
        }, 300);
      }
    };
    listeners.add(handler);
    return () => listeners.delete(handler);
  }, []);

  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[9997] flex w-[340px] max-w-[calc(100vw-40px)] flex-col gap-2">
      {items.map((t) => (
        <div
          key={t.id}
          className={`${t.leaving ? "toast-out" : "toast-in"} pointer-events-auto flex items-start gap-3 rounded-2xl border border-line bg-bg-elevated px-4 py-3 shadow-[0_24px_60px_-25px_rgba(0,0,0,0.4)]`}
        >
          <span
            className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
              t.type === "success" ? "bg-success" : t.type === "error" ? "bg-danger" : "bg-ink-2"
            }`}
          />
          <p className="flex-1 text-[13.5px] leading-[1.45] text-ink">{t.message}</p>
        </div>
      ))}
    </div>
  );
};
