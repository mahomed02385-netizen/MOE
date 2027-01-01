import { useState } from 'react';
import { AlertTriangle, ShieldCheck, X } from 'lucide-react';
import type { ConfirmActionState } from '../types';

interface Props {
  action: ConfirmActionState | null;
  onClose: () => void;
}

export function ConfirmActionModal({ action, onClose }: Props) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!action) return null;

  const handleConfirm = async () => {
    setIsSubmitting(true);
    setError(null);
    try {
      await action.onConfirm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-lg rounded-[28px] ios-glass-strong overflow-hidden">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-4.5">
          <div className="flex items-center gap-3">
            {action.destructive ? (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FF453A]/20 text-[#FF453A]">
                <AlertTriangle className="h-4 w-4" />
              </span>
            ) : (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0A84FF]/20 text-[#5AC8FA]">
                <ShieldCheck className="h-4 w-4" />
              </span>
            )}
            <h2 id="confirm-modal-title" className="font-display text-lg font-semibold text-white">
              {action.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="ios-glass-btn flex h-8 w-8 items-center justify-center rounded-full text-slate-300 hover:text-white"
            aria-label="Close confirmation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <p className="text-sm leading-relaxed text-slate-200">{action.description}</p>

          {action.details.length > 0 && (
            <div className="divide-y divide-white/10 rounded-[20px] ios-glass-inset">
              {action.details.map((item, idx) => (
                <div key={idx} className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <span className="shrink-0 text-xs font-medium text-slate-400">{item.label}</span>
                  <span className="break-words text-sm text-white sm:text-right">{item.value}</span>
                </div>
              ))}
            </div>
          )}

          {error && (
            <div className="rounded-2xl border border-[#FF453A]/40 bg-[#FF453A]/15 px-4 py-2.5 text-xs text-red-200">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-white/10 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="ios-glass-btn rounded-full px-5 py-2 text-sm font-medium text-slate-200 whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isSubmitting}
            className={`rounded-full px-5 py-2 text-sm font-semibold transition-all whitespace-nowrap ${
              action.destructive
                ? 'bg-[#FF453A] text-white shadow-[0_8px_22px_rgba(255,69,58,0.35)] hover:brightness-110'
                : 'ios-primary-btn'
            } disabled:opacity-60`}
          >
            {isSubmitting ? 'Processing…' : action.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
