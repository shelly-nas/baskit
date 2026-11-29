import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";

export type ToastAction = { label: string; onClick(): void };
type Show = (message: string, action?: ToastAction) => void;

const ToastContext = createContext<Show>(() => {});

/** Show a short confirmation at the bottom of the screen ("Name changed"), optionally with "Undo". */
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ message: string; action?: ToastAction } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = useCallback<Show>((message, action) => {
    clearTimeout(timer.current);
    setToast({ message, action });
    // A toast with an action stays longer, so there is time to tap it.
    timer.current = setTimeout(() => setToast(null), action ? 6000 : 2400);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toast && (
          <div className="toast">
            <Icon name="check" size={20} />
            {toast.message}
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
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
