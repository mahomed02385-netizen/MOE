import { Calendar, ContactRound, Lock, Mail, Mic, PhoneIncoming, Shield, Sparkles } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface Props {
  onSignIn: () => void;
  onContinueLocal: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export function SignedOutLanding({ onSignIn, onContinueLocal, isSigningIn, notice }: Props) {
  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col justify-between px-6 py-10">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4">
        <span className="font-display text-xl font-bold tracking-tight text-slate-100 whitespace-nowrap">
          MOE
        </span>
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-xs text-slate-400 whitespace-nowrap">
            Local-first executive workspace · Zero cloud database
          </span>
          <PWAInstallButton compact />
        </div>
      </header>

      <main className="mx-auto my-auto grid w-full max-w-5xl grid-cols-1 items-center gap-12 py-12 lg:grid-cols-12">
        <section className="space-y-6 lg:col-span-7">
          <p className="text-xs font-medium text-cyan-400">
            Personal &amp; Business Executive Assistant
          </p>
          <h1 className="font-display text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl">
            Voice-controlled command for your inbox, orders, callers, and daily business.
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-slate-300">
            Connect Google Workspace to read Gmail, scan incoming order emails, draft replies, and sync your Google Calendar—always requiring your confirmation before sending or changing anything. All business CRM records, habits, screened calls, invoices, and notes remain strictly on this device.
          </p>

          <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2">
            <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-4">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-100">
                <Mail className="h-4 w-4 text-cyan-400" />
                Live Gmail &amp; Calendar
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                Triage real threads, scan for customer orders, and schedule meetings with confirmation guards.
              </p>
            </div>
            <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-4">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-100">
                <PhoneIncoming className="h-4 w-4 text-amber-400" />
                Caller Screener &amp; WhatsApp Orders
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                Ask unknown numbers who they are, get instant answer verdicts, and fire WhatsApp order alerts.
              </p>
            </div>
            <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-4">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-100">
                <Mic className="h-4 w-4 text-cyan-400" />
                British M.O.E. Live Voice
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                Hands-free real-time voice conversations, spoken executive briefings, and voice announcements.
              </p>
            </div>
            <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-4">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-100">
                <Lock className="h-4 w-4 text-emerald-400" />
                Local Privacy &amp; Habit Learning
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                Learns your routines and writing style strictly on your device with instant export or wipe.
              </p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5">
          <div className="rounded-2xl border border-[#24324B] bg-[#111827] p-7">
            <h2 className="font-display text-xl font-semibold text-white">
              Connect Google Workspace
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Sign in with Google to unlock live Gmail, Google Calendar, and Google Contacts phone book sync. Your OAuth token stays strictly in memory for this session.
            </p>

            <div className="mt-5 space-y-2.5 border-y border-[#1F2A3E] py-4 text-xs text-slate-300">
              <div className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 shrink-0 text-cyan-400" />
                <span>Gmail · Read inbox, detect orders, compose and send with confirmation</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Calendar className="h-4 w-4 shrink-0 text-cyan-400" />
                <span>Google Calendar · View schedule and create or remove events with confirmation</span>
              </div>
              <div className="flex items-center gap-2.5">
                <ContactRound className="h-4 w-4 shrink-0 text-cyan-400" />
                <span>Google Contacts · Sync your phone book locally for caller ID and voice dialing</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Shield className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>Local Vault · CRM, orders, habits, notes, and invoices stay on this device</span>
              </div>
            </div>

            {notice && (
              <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                {notice}
              </div>
            )}

            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="gsi-material-button w-full"
              >
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                      <path fill="none" d="M0 0h48v48H0z" />
                    </svg>
                  </div>
                  <span className="gsi-material-button-contents">
                    {isSigningIn ? 'Signing in...' : 'Sign in with Google'}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={onContinueLocal}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#2D3C56] bg-[#161F30] px-4 text-sm font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-white"
              >
                <Sparkles className="h-4 w-4 text-cyan-400" />
                Continue in Local-Only Privacy Mode
              </button>

              <PWAInstallButton />
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-5xl items-center justify-between text-xs text-slate-500">
        <span>All business data stored strictly on your device.</span>
        <span>Press Cmd+K anytime once inside to launch commands.</span>
      </footer>
    </div>
  );
}
