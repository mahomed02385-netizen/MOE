import { useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Glasses,
  Shirt,
  Shuffle,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { speakAsJarvis, triggerHaptic } from '../services/audioAlerts';
import { MOE_POSES, useMoeWardrobe, type MoePoseId } from '../services/moeWardrobe';
import { MoeHologramPortrait, type MoeReactionKind } from './MoeHologramPortrait';

interface MoeWardrobeSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onTriggerReaction?: (kind: MoeReactionKind) => void;
  activePose?: MoePoseId;
  onSelectPose?: (pose: MoePoseId) => void;
  honorific?: string;
  voiceId?: string;
  speakingRate?: number;
  variant?: 'embedded' | 'modal';
}

export function MoeWardrobeSheet({
  isOpen,
  onClose,
  onTriggerReaction,
  activePose,
  onSelectPose,
  honorific = 'sir',
  voiceId,
  speakingRate,
  variant = 'modal',
}: MoeWardrobeSheetProps) {
  const {
    outfit,
    todayDayOfYear,
    activeDayOfYear,
    autoDaily,
    rayBanSilhouettes,
    featuredBrands,
    selectDayOfYear,
    stepDay,
    pickRandomDay,
    selectByBrand,
    selectByRayBan,
    setAutoDaily,
  } = useMoeWardrobe();

  const [localPose, setLocalPose] = useState<MoePoseId>('outfit');
  const [localReaction, setLocalReaction] = useState<{ kind: MoeReactionKind; seq: number } | null>(null);
  const [isPreviewSpeaking, setIsPreviewSpeaking] = useState(false);
  const idleLevelRef = useRef<number>(0);

  if (!isOpen) return null;

  const currentPose = activePose ?? localPose;

  const handleChoosePose = (poseId: MoePoseId) => {
    triggerHaptic('light');
    setLocalPose(poseId);
    onSelectPose?.(poseId);
  };

  const fireReaction = (kind: MoeReactionKind) => {
    triggerHaptic('light');
    setLocalReaction((prev) => ({ kind, seq: (prev?.seq ?? 0) + 1 }));
    onTriggerReaction?.(kind);
  };

  const handleSayHello = async () => {
    handleChoosePose('outfit');
    fireReaction('nod');
    setIsPreviewSpeaking(true);
    try {
      const greeting = `At your service, ${honorific}. ${outfit.greetingLine}`;
      await speakAsJarvis(greeting, voiceId, speakingRate);
    } finally {
      setIsPreviewSpeaking(false);
    }
  };

  const sheetInner = (
    <div className="flex h-full flex-col">
      <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-white/25 shrink-0" />

      <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#D4AF37]/20 text-[#FFD60A]">
            <Shirt className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold text-white truncate">
              365-Day Luxury Closet
            </h3>
            <p className="text-[11px] text-white/60 truncate">
              24 Couture Houses · Ray-Ban Exclusive
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="ios-glass-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-slate-200 hover:text-white"
          aria-label="Close wardrobe"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto py-3.5 space-y-4">
        {/* Live Frameless Companion Preview */}
        <div className="flex items-center gap-3.5 rounded-[22px] ios-glass-inset p-3.5">
          <button
            type="button"
            onClick={() => {
              const idx = MOE_POSES.findIndex((p) => p.id === currentPose);
              const next = MOE_POSES[(idx + 1) % MOE_POSES.length];
              handleChoosePose(next.id);
            }}
            className="relative h-24 w-24 shrink-0 overflow-visible active:scale-95 transition-transform"
            aria-label="Tap M.O.E. to cycle poses"
          >
            <MoeHologramPortrait
              isSpeaking={isPreviewSpeaking}
              levelRef={idleLevelRef}
              mode="assistant"
              mood={isPreviewSpeaking ? 'speaking' : 'idle'}
              pose={currentPose}
              autoPose={false}
              reactionSignal={localReaction}
              interactiveGaze
              seamless
              objectPositionY={0.34}
            />
          </button>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-semibold text-white truncate">{outfit.brandHouse}</span>
              <span
                className="inline-block h-2 w-2 rounded-full shrink-0"
                style={{ backgroundColor: outfit.accentHex }}
              />
              <span className="text-[11px] text-[#D4AF37] truncate">{outfit.colorwayName}</span>
            </div>
            <p className="text-[11px] leading-snug text-white/75 truncate">
              {outfit.rayBanModel} ({outfit.rayBanCode})
            </p>
            <p className="text-[10px] text-white/55 truncate">
              Day {outfit.dayOfYear} of 365 · {outfit.dateLabel} · {outfit.season}
            </p>
            <div className="pt-1 flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => void handleSayHello()}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[#0A84FF]/25 border border-[#0A84FF]/45 px-2.5 py-1 text-[11px] font-medium text-[#70D7FF] hover:bg-[#0A84FF]/35 active:scale-95 transition whitespace-nowrap"
              >
                <Volume2 className="h-3 w-3" />
                {isPreviewSpeaking ? 'Speaking…' : 'J.A.R.V.I.S.'}
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  pickRandomDay();
                  handleChoosePose('outfit');
                }}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/20 active:scale-95 transition whitespace-nowrap"
              >
                <Shuffle className="h-3 w-3 text-[#D4AF37]" />
                Surprise
              </button>
              <button
                type="button"
                onClick={() => {
                  const idx = MOE_POSES.findIndex((p) => p.id === currentPose);
                  const next = MOE_POSES[(idx + 1) % MOE_POSES.length];
                  handleChoosePose(next.id);
                }}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-white/20 active:scale-95 transition whitespace-nowrap"
              >
                <Sparkles className="h-3 w-3 text-[#5AC8FA]" />
                Pose
              </button>
            </div>
          </div>
        </div>

        {/* 365-Day Runway Calendar Stepper */}
        <div className="flex items-center justify-between gap-2 rounded-[20px] ios-glass-inset px-2.5 py-2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              stepDay(-1);
              handleChoosePose('outfit');
            }}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 active:scale-95 transition"
            aria-label="Previous day outfit"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              selectDayOfYear(todayDayOfYear);
              setAutoDaily(true);
              handleChoosePose('outfit');
            }}
            className="flex min-w-0 flex-1 flex-col items-center justify-center rounded-xl py-1 hover:bg-white/5 transition"
          >
            <span className="text-xs font-semibold text-white">
              Day {activeDayOfYear} / 365 · {outfit.dateLabel}
            </span>
            <span className="text-[10px] text-[#5AC8FA]">
              {activeDayOfYear === todayDayOfYear ? 'Today’s Scheduled Runway Look' : 'Tap to return to Today'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              stepDay(1);
              handleChoosePose('outfit');
            }}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 active:scale-95 transition"
            aria-label="Next day outfit"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* 6 Iconic Ray-Ban Shades Collection (100% Ray-Ban Exclusive) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
              <Glasses className="h-3.5 w-3.5 text-[#D4AF37]" />
              Ray-Ban Exclusive Eyewear
            </span>
            <span className="text-[10px] text-white/55">6 Authentic Frames</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {rayBanSilhouettes.map((rb) => {
              const isSelected = outfit.rayBanId === rb.id;
              return (
                <button
                  key={rb.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    selectByRayBan(rb.id);
                    handleChoosePose('outfit');
                  }}
                  className={`relative flex flex-col items-center rounded-[18px] p-2 text-center transition active:scale-[0.97] ${
                    isSelected
                      ? 'bg-[#0A84FF]/22 ring-1.5 ring-[#5AC8FA] shadow-[0_6px_18px_rgba(10,132,255,0.24)]'
                      : 'bg-white/[0.05] hover:bg-white/[0.1] ring-1 ring-white/10'
                  }`}
                >
                  <div className="relative h-12 w-12 overflow-hidden rounded-full bg-[#191B1E] ring-1 ring-white/20">
                    <img
                      src={rb.src}
                      alt={rb.modelName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top"
                    />
                    {isSelected && (
                      <span className="absolute right-0 bottom-0 flex h-4 w-4 items-center justify-center rounded-full bg-[#0A84FF] text-white shadow">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </div>
                  <span className="mt-1.5 text-[11px] font-semibold text-white whitespace-nowrap truncate max-w-full">
                    {rb.shortName}
                  </span>
                  <span className="text-[9px] text-white/55 font-mono">{rb.code}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Luxury Fashion House Quick-Jump */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-white">Luxury Fashion Houses</span>
            <span className="text-[10px] text-white/55">24 Houses in Rotation</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {featuredBrands.map((brand) => {
              const active = outfit.brandHouse === brand;
              return (
                <button
                  key={brand}
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    selectByBrand(brand);
                    handleChoosePose('outfit');
                  }}
                  className={`min-h-[32px] rounded-full px-3 py-1 text-[11px] font-medium whitespace-nowrap transition active:scale-95 ${
                    active
                      ? 'bg-[#D4AF37]/25 text-[#FFD60A] border border-[#D4AF37]/55'
                      : 'bg-white/[0.06] text-slate-200 border border-white/10 hover:bg-white/[0.14]'
                  }`}
                >
                  {brand}
                </button>
              );
            })}
          </div>
        </div>

        {/* Auto 365-Day Daily Dress-Up Toggle */}
        <div className="flex items-center justify-between gap-3 rounded-[20px] ios-glass-inset px-3.5 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <Calendar className="h-4 w-4 shrink-0 text-[#D4AF37]" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">Auto 365-Day Couture Rotation</p>
              <p className="text-[11px] text-white/55 truncate">
                Changes designer look automatically every calendar day
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoDaily}
            onClick={() => {
              triggerHaptic('light');
              setAutoDaily(!autoDaily);
            }}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
              autoDaily ? 'bg-[#30D158]' : 'bg-white/20'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform ${
                autoDaily ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Expressive Pose Picker */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-white">Natural Human Gestures</span>
            <span className="text-[10px] text-white/55">3D Parallax + Micro-Nods</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {MOE_POSES.map((p) => {
              const isSelected = currentPose === p.id;
              const thumbSrc = p.src || outfit.src;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleChoosePose(p.id)}
                  className={`flex flex-col items-center rounded-[18px] p-2 text-center transition active:scale-[0.97] ${
                    isSelected
                      ? 'bg-[#0A84FF]/22 ring-1.5 ring-[#5AC8FA]'
                      : 'bg-white/[0.05] hover:bg-white/[0.1] ring-1 ring-white/10'
                  }`}
                >
                  <div className="h-11 w-11 overflow-hidden rounded-full bg-[#191B1E] ring-1 ring-white/20">
                    <img
                      src={thumbSrc}
                      alt={p.label}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                  <span className="mt-1.5 text-[11px] font-medium text-white whitespace-nowrap truncate max-w-full">
                    {p.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );

  if (variant === 'embedded') {
    return (
      <div className="absolute inset-x-3.5 top-1 bottom-1 z-30 flex flex-col rounded-[30px] ios-glass-strong p-4">
        {sheetInner}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-md p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[86dvh] rounded-t-[32px] sm:rounded-[32px] ios-glass-strong p-5 pb-safe flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {sheetInner}
      </div>
    </div>
  );
}
