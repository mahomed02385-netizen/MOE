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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#2D3C56] bg-[#111827] shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#1F2A3E] px-6 py-4">
          <div className="flex items-center gap-3">
            {action.destructive ? (
              <AlertTriangle className="h-5 w-5 shrink-0 text-red-400" />
            ) : (
              <ShieldCheck className="h-5 w-5 shrink-0 text-cyan-400" />
            )}
            <h2 id="confirm-modal-title" className="font-display text-lg font-semibold text-slate-100">
              {action.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
            aria-label="Close confirmation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <p className="text-sm leading-relaxed text-slate-300">{action.description}</p>

          {action.details.length > 0 && (
            <div className="divide-y divide-[#1F2A3E] rounded-lg border border-[#1F2A3E] bg-[#0B111E]">
              {action.details.map((item, idx) => (
                <div key={idx} className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <span className="shrink-0 text-xs font-medium text-slate-400">{item.label}</span>
                  <span className="break-words text-sm text-slate-100 sm:text-right">{item.value}</span>
                </div>
              ))}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-[#1F2A3E] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg border border-[#2D3C56] bg-transparent px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white whitespace-nowrap"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isSubmitting}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
              action.destructive
                ? 'bg-red-600 text-white hover:bg-red-500'
                : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
            } disabled:opacity-60`}
          >
            {isSubmitting ? 'Processing...' : action.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
