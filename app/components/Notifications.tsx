import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { CheckCircle2, AlertCircle, Info, TriangleAlert, X } from "lucide-react";

type NotificationVariant = "success" | "error" | "info" | "warning";

type NotificationAction = {
  label: string;
  onClick: () => void;
};

type NotificationInput = {
  title?: string;
  message: string;
  variant?: NotificationVariant;
  durationMs?: number;
  action?: NotificationAction;
};

type NotificationItem = NotificationInput & {
  id: string;
  variant: NotificationVariant;
};

type NotificationContextValue = {
  notify: (input: NotificationInput) => void;
};

const NotificationContext = createContext<NotificationContextValue | null>(null);

const DEFAULT_DURATION_MS = 3800;

const variantStyles: Record<NotificationVariant, string> = {
  success: "border-l-4 border-l-emerald-500",
  error: "border-l-4 border-l-rose-500",
  info: "border-l-4 border-l-sky-500",
  warning: "border-l-4 border-l-amber-500",
};

const variantIcon: Record<NotificationVariant, typeof CheckCircle2> = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
  warning: TriangleAlert,
};

const iconStyles: Record<NotificationVariant, string> = {
  success: "text-emerald-400",
  error: "text-rose-400",
  info: "text-sky-400",
  warning: "text-amber-400",
};

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const timersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const dismiss = useCallback((id: string) => {
    setItems((previous) => previous.filter((item) => item.id !== id));
    const timer = timersRef.current[id];
    if (timer) {
      clearTimeout(timer);
      delete timersRef.current[id];
    }
  }, []);

  const notify = useCallback(
    ({ variant = "info", durationMs = DEFAULT_DURATION_MS, ...rest }: NotificationInput) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
      const nextItem: NotificationItem = { id, variant, durationMs, ...rest };
      setItems((previous) => [...previous, nextItem]);

      timersRef.current[id] = setTimeout(() => {
        dismiss(id);
      }, durationMs);
    },
    [dismiss]
  );

  useEffect(() => {
    return () => {
      Object.values(timersRef.current).forEach((timer) => clearTimeout(timer));
      timersRef.current = {};
    };
  }, []);

  const contextValue = useMemo(
    () => ({ notify }),
    [notify]
  );

  return (
    <NotificationContext.Provider value={contextValue}>
      {children}
      <div className="pointer-events-none fixed right-4 top-4 z-50 flex w-[min(26rem,calc(100vw-2rem))] flex-col gap-2">
        {items.map((item) => {
          const Icon = variantIcon[item.variant];
          return (
            <div
              key={item.id}
              className={`pointer-events-auto rounded-md border border-gray-700 bg-gray-900 px-3 py-3 text-gray-100 shadow ${variantStyles[item.variant]}`}
              role="status"
              aria-live="polite"
            >
              <div className="flex items-start gap-3">
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconStyles[item.variant]}`} />
                <div className="min-w-0 flex-1">
                  {item.title && <p className="text-sm font-semibold text-gray-100">{item.title}</p>}
                  <p className="text-sm leading-snug text-gray-300">{item.message}</p>
                  {item.action && (
                    <button
                      onClick={() => {
                        item.action?.onClick();
                        dismiss(item.id);
                      }}
                      className="mt-2 rounded-md border border-gray-600 px-2 py-1 text-xs font-medium text-gray-200 hover:bg-gray-800"
                    >
                      {item.action.label}
                    </button>
                  )}
                </div>
                <button
                  onClick={() => dismiss(item.id)}
                  className="rounded p-1 text-gray-400 hover:bg-gray-800 hover:text-gray-200"
                  aria-label="Dismiss notification"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error("useNotifications must be used within NotificationProvider");
  }

  const notify = context.notify;

  const notifySuccess = useCallback(
    (message: string, title?: string) => {
      notify({ message, title, variant: "success" });
    },
    [notify]
  );

  const notifyError = useCallback(
    (message: string, title?: string) => {
      notify({ message, title, variant: "error" });
    },
    [notify]
  );

  const notifyInfo = useCallback(
    (message: string, title?: string) => {
      notify({ message, title, variant: "info" });
    },
    [notify]
  );

  const notifyWarning = useCallback(
    (message: string, title?: string, action?: NotificationAction) => {
      notify({
        message,
        title,
        variant: "warning",
        action,
        durationMs: action ? 7000 : DEFAULT_DURATION_MS,
      });
    },
    [notify]
  );

  return useMemo(
    () => ({
      notify,
      notifySuccess,
      notifyError,
      notifyInfo,
      notifyWarning,
    }),
    [notify, notifySuccess, notifyError, notifyInfo, notifyWarning]
  );
}
