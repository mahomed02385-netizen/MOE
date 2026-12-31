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
            ? 'inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap shrink-0'
            : 'flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition'
        }
        title="Install MOE on your phone Home Screen"
      >
        {isIOS ? <Smartphone className="h-3.5 w-3.5 shrink-0" /> : <Download className="h-3.5 w-3.5 shrink-0" />}
        <span>{label}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#24324B] bg-[#0B111E] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-white">Install MOE on Your Phone</h3>
                <p className="text-xs text-slate-400 mt-1">
                  Run full-screen from your Home Screen with quick voice, HUD, and studio shortcuts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-[#162033] hover:text-white"
                aria-label="Close install guide"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ol className="space-y-3 text-xs text-slate-200">
              <li className="flex items-start gap-2.5 rounded-lg border border-[#1F2A3E] bg-[#111827] p-3">
                <span className="font-mono text-cyan-400 font-semibold">1.</span>
                <span>
                  On <strong className="text-white">iPhone (Safari)</strong>, tap the{' '}
                  <strong className="inline-flex items-center gap-1 text-cyan-300">
                    <Share className="h-3.5 w-3.5" /> Share
                  </strong>{' '}
                  icon at the bottom bar. On <strong className="text-white">Android (Chrome)</strong>, tap the top-right{' '}
                  <strong className="text-white">⋮ menu</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-lg border border-[#1F2A3E] bg-[#111827] p-3">
                <span className="font-mono text-cyan-400 font-semibold">2.</span>
                <span>
                  Tap <strong className="text-white">Add to Home Screen</strong> (or <strong className="text-white">Install App</strong>), then confirm <strong className="text-white">Add</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-lg border border-[#1F2A3E] bg-[#111827] p-3">
                <span className="font-mono text-cyan-400 font-semibold">3.</span>
                <span>
                  Optional: Assign your <strong className="text-white">iPhone Action Button</strong> or a{' '}
                  <strong className="text-white">Siri Shortcut</strong> to open{' '}
                  <code className="font-mono text-cyan-300">/?action=voice</code> for instant hands-free MOE.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[44px] rounded-lg bg-cyan-500 text-slate-950 font-semibold text-xs hover:bg-cyan-400 transition"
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
    <div className="fixed top-2 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-amber-500/40 bg-[#111827]/95 px-3.5 py-2 text-xs text-amber-300 shadow-lg backdrop-blur-md flex items-center gap-2">
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Offline mode — local vault, CRM, orders &amp; costing calculator remain available.</span>
    </div>
  );
}
