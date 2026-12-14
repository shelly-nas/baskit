import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";

export type ToastAction = { label: string; onClick(): void };
type Show = (message: string, action?: ToastAction) => void;

const ToastContext = createContext<Show>(() => {});
/** As long as the fade-out in app.css (.toast.is-leaving). */
const LEAVE_MS = 220;

/** Show a short confirmation at the bottom of the screen ("Name changed"), optionally with "Undo"; a cross closes it at once. */
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; action?: ToastAction; leaving?: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = useCallback<Show>((message, action) => {
    clearTimeout(timer.current);
    setToast({ message, action });
    // A toast with an action stays longer, so there is time to tap it. It fades out before it goes.
    timer.current = setTimeout(
      () => {
        setToast((t) => t && { ...t, leaving: true });
        timer.current = setTimeout(() => setToast(null), LEAVE_MS);
      },
      (action ? 6000 : 2400) - LEAVE_MS,
    );
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toast && (
          <div className={`toast${toast.leaving ? " is-leaving" : ""}`}>
            <Icon name="check" size={20} />
            <span className="toast-message">{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                className="toast-action"
                onClick={() => {
                  clearTimeout(timer.current);
                  setToast(null);
                  toast.action!.onClick();
                }}
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              className="toast-close"
              aria-label="Close"
              onClick={() => {
                clearTimeout(timer.current);
                setToast(null);
              }}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
