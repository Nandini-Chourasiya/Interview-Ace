import { useEffect, useState, createContext, useContext } from "react";
import { createPortal } from "react-dom";
import { Button } from "./Button";

const ConfirmContext = createContext(null);

export const ConfirmProvider = ({ children }) => {
  const [state, setState] = useState(null);

  const confirmFn = (opts) =>
    new Promise((resolve) => {
      setState({ ...opts, resolve });
    });

  const close = (result) => {
    if (state?.resolve) state.resolve(result);
    setState(null);
  };

  useEffect(() => {
    if (!state) return;
    const onKey = (e) => {
      if (e.key === "Escape") close(false);
      if (e.key === "Enter") close(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state]);

  return (
    <ConfirmContext.Provider value={confirmFn}>
      {children}
      {state && createPortal(
        <div className="modal-backdrop fixed inset-0 z-[9996] flex items-center justify-center bg-black/45 p-5">
          <div className="modal-panel w-full max-w-[420px] rounded-3xl border border-line bg-bg-elevated p-6 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.5)]">
            <h3 className="display text-[20px] leading-[1.2] text-ink">{state.title || "Are you sure?"}</h3>
            {state.body && <p className="mt-3 text-[14px] leading-[1.55] text-ink-2">{state.body}</p>}
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="outline" size="md" onClick={() => close(false)}>{state.cancelText || "Cancel"}</Button>
              <Button size="md" className={state.danger ? "!bg-danger !border-danger hover:!bg-danger/85" : ""} onClick={() => close(true)}>{state.confirmText || "Confirm"}</Button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </ConfirmContext.Provider>
  );
};

export const useConfirm = () => {
  const ctx = useContext(ConfirmContext);
  if (!ctx) return async (opts) => window.confirm(opts.body || opts.title || "Are you sure?");
  return ctx;
};
