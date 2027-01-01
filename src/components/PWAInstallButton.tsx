import { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  shortLabel?: boolean;
}

export function PWAInstallButton({ compact = false, shortLabel = false }: PWAInstallButtonProps) {
  const { canInstallNative, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (canInstallNative) {
      await promptInstall();
    } else {
      setShowIOSGuide(true);
    }
  };

  const label = shortLabel
    ? 'Install'
    : isIOS
      ? 'Install on iPhone'
      : 'Install on Phone';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'ios-glass-btn inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-[#30D158] whitespace-nowrap shrink-0'
            : 'ios-glass-btn flex w-full min-h-[42px] items-center justify-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-[#30D158]'
        }
        title="Install M.O.E. on your phone Home Screen"
      >
        {isIOS ? <Smartphone className="h-3.5 w-3.5 shrink-0" /> : <Download className="h-3.5 w-3.5 shrink-0" />}
        <span>{label}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-[30px] ios-glass-strong p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-white">Install M.O.E. on Your Phone</h3>
                <p className="text-xs text-slate-300/80 mt-1">
                  Run full-screen from your Home Screen with quick voice, HUD, and studio shortcuts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="ios-glass-btn flex h-8 w-8 items-center justify-center rounded-full text-slate-300 hover:text-white"
                aria-label="Close install guide"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ol className="divide-y divide-white/10 rounded-[22px] ios-glass-inset text-xs text-slate-200">
              <li className="flex items-start gap-3 p-3.5">
                <span className="font-mono text-[#5AC8FA] font-semibold">1.</span>
                <span>
                  On <strong className="text-white">iPhone (Safari)</strong>, tap the{' '}
                  <strong className="inline-flex items-center gap-1 text-[#5AC8FA]">
                    <Share className="h-3.5 w-3.5" /> Share
                  </strong>{' '}
                  icon at the bottom bar. On <strong className="text-white">Android (Chrome)</strong>, tap the top-right{' '}
                  <strong className="text-white">⋮ menu</strong>.
                </span>
              </li>
              <li className="flex items-start gap-3 p-3.5">
                <span className="font-mono text-[#5AC8FA] font-semibold">2.</span>
                <span>
                  Tap <strong className="text-white">Add to Home Screen</strong> (or <strong className="text-white">Install App</strong>), then confirm <strong className="text-white">Add</strong>.
                </span>
              </li>
              <li className="flex items-start gap-3 p-3.5">
                <span className="font-mono text-[#5AC8FA] font-semibold">3.</span>
                <span>
                  Optional: Assign your <strong className="text-white">iPhone Action Button</strong> or a{' '}
                  <strong className="text-white">Siri Shortcut</strong> to open{' '}
                  <code className="font-mono text-[#5AC8FA]">/?action=voice</code> for instant hands-free M.O.E.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="ios-primary-btn w-full min-h-[44px] rounded-full font-semibold text-xs"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed top-3 left-1/2 z-50 -translate-x-1/2 rounded-full ios-dynamic-island px-4 py-2 text-xs text-[#FFD60A] flex items-center gap-2 whitespace-nowrap">
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Offline mode — local vault &amp; tools remain available.</span>
    </div>
  );
}
