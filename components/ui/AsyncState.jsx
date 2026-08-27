import { AlertCircle, Inbox, LoaderCircle } from "lucide-react";

const variants = {
  loading: { icon: LoaderCircle, className: "text-blue-700", iconClassName: "animate-spin" },
  empty: { icon: Inbox, className: "text-slate-600", iconClassName: "" },
  error: { icon: AlertCircle, className: "text-red-700", iconClassName: "" },
};

export default function AsyncState({ type = "empty", title, message, action }) {
  const variant = variants[type] || variants.empty;
  const Icon = variant.icon;
  return (
    <div role={type === "error" ? "alert" : "status"} aria-live="polite" className={`ui-card flex min-h-40 flex-col items-center justify-center p-6 text-center ${variant.className}`}>
      <Icon className={`mb-3 size-6 ${variant.iconClassName}`} aria-hidden="true" />
      <h2 className="font-semibold">{title}</h2>
      {message && <p className="mt-1 max-w-md text-sm opacity-80">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
