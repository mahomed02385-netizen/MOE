import { useEffect, useState } from 'react';
import { ExternalLink, MessageSquare, PhoneCall, PhoneForwarded, X } from 'lucide-react';
import type { PendingCallAction } from '../types';
import {
  buildFaceTimeAudioLink,
  buildSmsLink,
  buildTelLink,
  buildWhatsAppLink,
} from '../services/localVault';

interface Props {
  action: PendingCallAction | null;
  onClose: () => void;
}

export function CallActionModal({ action, onClose }: Props) {
  const [messageText, setMessageText] = useState('');

  useEffect(() => {
    setMessageText(action?.message || '');
  }, [action]);

  if (!action) return null;

  const telHref = buildTelLink(action.phoneNumber);
  const faceTimeHref = buildFaceTimeAudioLink(action.phoneNumber);
  const smsHref = buildSmsLink(action.phoneNumber, messageText);
  const waHref = buildWhatsAppLink(action.phoneNumber, messageText || `Hi ${action.contactName}, `);

  const primaryIsPhone = action.channel === 'phone';
  const primaryIsWhatsApp = action.channel === 'whatsapp';
  const primaryIsSms = action.channel === 'sms';
  const primaryIsFaceTime = action.channel === 'facetime';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/75 p-4 pb-safe backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-cyan-500/40 bg-[#0B111E] p-6 shadow-[0_0_50px_rgba(0,216,255,0.18)] space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-cyan-400">
              MOE Direct Dial Ready
            </p>
            <h3 className="mt-1 font-display text-xl font-semibold text-white">
              {action.contactName}
            </h3>
            {action.company && <p className="text-xs text-slate-400">{action.company}</p>}
            <p className="mt-1.5 font-mono text-base font-medium tabular-nums text-cyan-300">
              {action.phoneNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:bg-[#162033] hover:text-white"
            aria-label="Dismiss call sheet"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {action.note && (
          <p className="rounded-lg border border-[#1F2A3E] bg-[#111827] px-3.5 py-2.5 text-xs text-slate-300">
            {action.note}
          </p>
        )}

        {(primaryIsWhatsApp || primaryIsSms || messageText) && (
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-slate-400">
              Prepared message (for SMS or WhatsApp)
            </label>
            <textarea
              rows={2}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Optional message text..."
              className="w-full resize-none rounded-lg border border-[#24324B] bg-[#111827] p-3 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
            />
          </div>
        )}

        <div className="grid grid-cols-1 gap-2.5">
          <a
            href={telHref}
            onClick={() => setTimeout(onClose, 300)}
            className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition ${
              primaryIsPhone
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
            }`}
          >
            <PhoneCall className="h-4 w-4" />
            Call {action.contactName} Now
          </a>

          <div className="grid grid-cols-3 gap-2">
            <a
              href={waHref}
              target="_blank"
              rel="noreferrer"
              onClick={() => setTimeout(onClose, 300)}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition whitespace-nowrap ${
                primaryIsWhatsApp
                  ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                  : 'border border-[#24324B] bg-[#111827] text-emerald-300 hover:border-emerald-500/40'
              }`}
            >
              WhatsApp
              <ExternalLink className="h-3 w-3" />
            </a>

            <a
              href={smsHref}
              onClick={() => setTimeout(onClose, 300)}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition whitespace-nowrap ${
                primaryIsSms
                  ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                  : 'border border-[#24324B] bg-[#111827] text-slate-200 hover:border-cyan-500/40'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              SMS
            </a>

            <a
              href={faceTimeHref}
              onClick={() => setTimeout(onClose, 300)}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition whitespace-nowrap ${
                primaryIsFaceTime
                  ? 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                  : 'border border-[#24324B] bg-[#111827] text-cyan-300 hover:border-cyan-500/40'
              }`}
            >
              <PhoneForwarded className="h-3.5 w-3.5" />
              FaceTime
            </a>
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-500">
          On iPhone, tapping Call opens the native Phone dialer confirmation immediately.
        </p>
      </div>
    </div>
  );
}
