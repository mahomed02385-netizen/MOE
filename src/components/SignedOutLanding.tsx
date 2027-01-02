import { useRef, useState } from 'react';
import { Mic, ShieldCheck, ShoppingBag } from 'lucide-react';
import { triggerHaptic } from '../services/audioAlerts';
import { useMoeWardrobe } from '../services/moeWardrobe';
import { MoeHologramPortrait, type MoeReactionKind } from './MoeHologramPortrait';
import { PWAInstallButton } from './PWAInstallButton';

interface Props {
  onSignIn: () => void;
  onContinueLocal: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

const REACTIONS: MoeReactionKind[] = ['wink', 'smile', 'wave', 'nod'];

export function SignedOutLanding({ onSignIn, onContinueLocal, isSigningIn, notice }: Props) {
  const idleLevelRef = useRef<number>(0);
  const { outfit } = useMoeWardrobe();
  const [reaction, setReaction] = useState<{ kind: MoeReactionKind; seq: number } | null>(null);

  const handleTapMemoji = () => {
    triggerHaptic('light');
    setReaction((prev) => {
      const nextSeq = (prev?.seq ?? 0) + 1;
      return { kind: REACTIONS[nextSeq % REACTIONS.length], seq: nextSeq };
    });
  };

  return (
    <div className="min-h-[100dvh] ios-wallpaper text-[#F5F7FA] flex flex-col justify-between pt-safe pb-safe px-safe overflow-x-hidden">
      {/* Minimal Apple 3-Zone Top Bar */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-5 pt-4 pb-2 sm:px-8 sm:pt-7">
        <span className="font-display text-lg font-bold tracking-[0.12em] text-white whitespace-nowrap shrink-0">
          M.O.E.
        </span>
        <div className="flex items-center gap-2.5 shrink-0">
          <PWAInstallButton compact shortLabel />
        </div>
      </header>

      {/* Main Apple Onboarding Stage — Native iPhone Stack on Mobile, Balanced 2-Column on Desktop */}
      <main className="mx-auto my-auto grid w-full max-w-5xl grid-cols-1 items-center gap-8 px-5 py-6 sm:px-8 sm:py-10 lg:grid-cols-12 lg:gap-12">
        {/* Left: Apple Contact Poster Memoji Hero + Clean 3-Row Welcome Features */}
        <section className="flex flex-col items-center text-center lg:col-span-7 lg:items-start lg:text-left space-y-6">
          {/* Interactive Living 3D Frameless M.O.E. Hero (Tap to interact · wears today's 365-day Ray-Ban luxury look) */}
          <div className="flex flex-col items-center lg:items-start gap-2">
            <button
              type="button"
              onClick={handleTapMemoji}
              aria-label="Tap M.O.E. to say hello"
              className="group relative flex items-center justify-center transition-transform duration-200 active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF] rounded-3xl"
            >
              <div className="pointer-events-none absolute -inset-4 rounded-full bg-[radial-gradient(circle,rgba(10,132,255,0.28)_0%,rgba(90,200,250,0.08)_50%,transparent_72%)] blur-2xl" />
              <div className="relative h-40 w-40 sm:h-48 sm:w-48 overflow-visible">
                <MoeHologramPortrait
                  isSpeaking={false}
                  levelRef={idleLevelRef}
                  mode="assistant"
                  mood="idle"
                  reactionSignal={reaction}
                  interactiveGaze
                  seamless
                  objectPositionY={0.34}
                />
              </div>
            </button>
            <span className="text-[11px] font-medium text-white/55">
              Day {outfit.dayOfYear}/365 · {outfit.brandHouse} &amp; {outfit.rayBanModel.replace('Ray-Ban ', 'Ray-Ban ')}
            </span>
          </div>

          <div className="space-y-2.5 max-w-xl">
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white leading-[1.08]">
              Meet M.O.E.
            </h1>
            <p className="text-sm sm:text-lg leading-relaxed text-[#A1A7B5]">
              Your private executive assistant for live voice, WhatsApp garment orders, caller screening, and daily operations.
            </p>
          </div>

          {/* Authentic Apple iOS Welcome 3-Row Feature List (Pure Whitespace, Zero Nested Cards) */}
          <div className="w-full max-w-lg space-y-4 pt-1 text-left">
            <div className="flex items-start gap-3.5">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0A84FF]/18 text-[#5AC8FA]">
                <Mic className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-white">Live Voice &amp; Caller Screening</h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[#9AA4B6]">
                  Hands-free British voice commands, spoken executive briefings, and live unknown-caller verdicts.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FF9F0A]/18 text-[#FF9F0A]">
                <ShoppingBag className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-white">Orders, Studio &amp; SA 15% VAT</h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[#9AA4B6]">
                  Manage WhatsApp clothing orders, XS–3XL production runs, quote approval sheets, and ZAR invoices.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#30D158]/18 text-[#30D158]">
                <ShieldCheck className="h-[18px] w-[18px]" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-white">Private by Design</h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[#9AA4B6]">
                  Confirmation guards before every email or calendar change, with local-first storage and optional encrypted cloud sync.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Right: Apple-Grade Liquid Glass Sign-In Sheet */}
        <section className="w-full max-w-md mx-auto lg:col-span-5 lg:max-w-none">
          <div className="rounded-[32px] ios-glass-strong p-6 sm:p-8 space-y-6">
            <div className="space-y-1.5 text-center sm:text-left">
              <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-white">
                Sign in to continue
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed text-[#9AA4B6]">
                Connect Google for Gmail, Calendar, Contacts, and cross-device cloud sync—or start privately on this device.
              </p>
            </div>

            {notice && (
              <div className="rounded-2xl border border-[#FF9F0A]/40 bg-[#FF9F0A]/15 px-4 py-3 text-xs text-amber-100">
                {notice}
              </div>
            )}

            <div className="space-y-3">
              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="gsi-material-button w-full !h-[50px] !text-[15px]"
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
                    {isSigningIn ? 'Signing in…' : 'Continue with Google'}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={onContinueLocal}
                className="ios-glass-btn flex h-[50px] w-full items-center justify-center rounded-full px-5 text-[15px] font-medium text-white"
              >
                Continue on This Device
              </button>
            </div>

            <div className="pt-1 border-t border-white/10 text-center space-y-1.5">
              <p className="text-[11px] leading-relaxed text-[#8E96A6]">
                Local-first vault · Gmail, Calendar &amp; Contacts access stays strictly under your approval.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Apple Footer */}
      <footer className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-center sm:justify-between gap-2 px-5 pb-5 pt-2 sm:px-8 text-[11px] text-[#7D8596]">
        <span>Designed for iPhone, iPad &amp; Desktop</span>
        <span className="hidden sm:inline">Press ⌘K anytime once inside for Spotlight</span>
      </footer>
    </div>
  );
}
