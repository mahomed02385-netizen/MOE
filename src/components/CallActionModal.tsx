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
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/65 p-4 pb-safe backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-[32px] ios-glass-strong p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto -mt-2 h-1 w-10 rounded-full bg-white/25 sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#5AC8FA]">
              M.O.E. Direct Dial Ready
            </p>
            <h3 className="mt-1 font-display text-xl font-semibold text-white">
              {action.contactName}
            </h3>
            {action.company && <p className="text-xs text-slate-300/80">{action.company}</p>}
            <p className="mt-1.5 font-mono text-base font-medium tabular-nums text-[#5AC8FA]">
              {action.phoneNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ios-glass-btn flex h-9 w-9 items-center justify-center rounded-full text-slate-300 hover:text-white"
            aria-label="Dismiss call sheet"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {action.note && (
          <p className="rounded-[20px] ios-glass-inset px-4 py-3 text-xs text-slate-200">
            {action.note}
          </p>
        )}

        {(primaryIsWhatsApp || primaryIsSms || messageText) && (
          <div className="space-y-1.5">
            <label className="text-[11px] font-medium text-slate-300">
              Prepared message (for SMS or WhatsApp)
            </label>
            <textarea
              rows={2}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Optional message text…"
              className="w-full resize-none rounded-[18px] border border-white/15 bg-white/[0.06] p-3.5 text-xs text-white placeholder-slate-400 outline-none focus:border-[#5AC8FA]"
            />
          </div>
        )}

        <div className="grid grid-cols-1 gap-2.5">
          <a
            href={telHref}
            onClick={() => setTimeout(onClose, 300)}
            className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition active:scale-[0.98] ${
              primaryIsPhone
                ? 'bg-[#30D158] text-slate-950 shadow-[0_8px_24px_rgba(48,209,88,0.35)] hover:brightness-110'
                : 'border border-[#30D158]/40 bg-[#30D158]/18 text-[#30D158] hover:bg-[#30D158]/28'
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
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition whitespace-nowrap ${
                primaryIsWhatsApp
                  ? 'ios-primary-btn'
                  : 'ios-glass-btn text-[#30D158]'
              }`}
            >
              WhatsApp
              <ExternalLink className="h-3 w-3" />
            </a>

            <a
              href={smsHref}
              onClick={() => setTimeout(onClose, 300)}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition whitespace-nowrap ${
                primaryIsSms
                  ? 'ios-primary-btn'
                  : 'ios-glass-btn text-white'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              SMS
            </a>

            <a
              href={faceTimeHref}
              onClick={() => setTimeout(onClose, 300)}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition whitespace-nowrap ${
                primaryIsFaceTime
                  ? 'ios-primary-btn'
                  : 'ios-glass-btn text-[#5AC8FA]'
              }`}
            >
              <PhoneForwarded className="h-3.5 w-3.5" />
              FaceTime
            </a>
          </div>
        </div>

        <p className="text-center text-[11px] text-slate-400">
          On iPhone, tapping Call opens the native Phone dialer immediately.
        </p>
      </div>
    </div>
  );
}
