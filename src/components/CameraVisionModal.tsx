import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  FileText,
  FlipHorizontal2,
  ImagePlus,
  Loader2,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';

export type VisionPreset = 'general' | 'fabric_qc' | 'print_embroidery' | 'sketch_mockup' | 'receipt_doc';

export interface VisionInspectionResult {
  verdict: string;
  summary: string;
  issues: string[];
  recommendations: string[];
  spokenReply: string;
}

interface CameraVisionModalProps {
  isOpen: boolean;
  honorific: string;
  businessName: string;
  habitsText: string;
  onSpeakText: (text: string) => void;
  onSaveToVault: (title: string, content: string) => void;
  onClose: () => void;
}

const PRESETS: Array<{ id: VisionPreset; label: string; hint: string }> = [
  { id: 'fabric_qc', label: 'Fabric & Stitch QC', hint: 'Check weave, GSM feel, seam tension, defects' },
  { id: 'print_embroidery', label: 'Print / Embroidery', hint: 'Inspect placement, ink cure, registration, density' },
  { id: 'sketch_mockup', label: 'Sketch / Design', hint: 'Review typography, proportions, colorway balance' },
  { id: 'receipt_doc', label: 'Receipt / Spec Sheet', hint: 'Extract ZAR amounts, supplier specs, quantities' },
  { id: 'general', label: 'General Look', hint: 'Ask MOE anything about what your camera sees' },
];

export function CameraVisionModal({
  isOpen,
  honorific,
  businessName,
  habitsText,
  onSpeakText,
  onSaveToVault,
  onClose,
}: CameraVisionModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [preset, setPreset] = useState<VisionPreset>('fabric_qc');
  const [question, setQuestion] = useState('');
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<VisionInspectionResult | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopCamera();
      setCameraError(null);
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCameraError('Live camera stream unavailable here—use Capture / Upload Photo below.');
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraReady(true);
      } catch {
        setCameraError('Camera access was blocked or unavailable. You can still take or pick a photo below.');
      }
    },
    [stopCamera]
  );

  useEffect(() => {
    if (isOpen && !capturedPreview) {
      startCamera(facingMode);
    } else if (!isOpen) {
      stopCamera();
    }
    return () => {
      if (!isOpen) stopCamera();
    };
  }, [isOpen, facingMode, capturedPreview, startCamera, stopCamera]);

  if (!isOpen) return null;

  const inspectImageDataUrl = async (dataUrl: string) => {
    setCapturedPreview(dataUrl);
    stopCamera();
    setAnalyzing(true);
    setApiError(null);
    setResult(null);
    setSavedToast(false);

    try {
      const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      const mimeType = match ? match[1] : 'image/jpeg';
      const imageBase64 = match ? match[2] : dataUrl.split(',')[1] || '';

      const res = await fetch('/api/vision/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          preset,
          question: question.trim(),
          honorific,
          businessName,
          habitsText,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Vision inspection failed.');

      const parsed: VisionInspectionResult = {
        verdict: data.verdict || 'Inspection Complete',
        summary: data.summary || 'Visual review completed.',
        issues: Array.isArray(data.issues) ? data.issues : [],
        recommendations: Array.isArray(data.recommendations) ? data.recommendations : [],
        spokenReply: data.spokenReply || data.summary || '',
      };
      setResult(parsed);
      if (parsed.spokenReply) {
        onSpeakText(parsed.spokenReply);
      }
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to inspect photo.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSnapFromLiveCamera = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    inspectImageDataUrl(dataUrl);
  };

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (dataUrl) inspectImageDataUrl(dataUrl);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleReset = () => {
    setCapturedPreview(null);
    setResult(null);
    setApiError(null);
    setSavedToast(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#02070D]/90 p-3 backdrop-blur-md">
      <div className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-cyan-500/30 bg-[#0A111E] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1F2A3E] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-500/40 bg-cyan-500/15 text-cyan-300">
              <Camera className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-sm font-semibold text-white">MOE Live Camera Vision</h2>
              <p className="text-[11px] text-slate-400">
                Inspect fabric swatches, print alignment, sketches, or receipts
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Close camera vision"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {/* Preset Lens Selector */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPreset(p.id)}
                className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  preset === p.id
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-200'
                    : 'border-[#24324B] bg-[#111827] text-slate-400 hover:text-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Viewfinder / Captured Photo */}
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#24324B] bg-black">
            {capturedPreview ? (
              <img
                src={capturedPreview}
                alt="Captured visual frame for MOE"
                className="h-full w-full object-contain"
              />
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
                {/* Crisp optical corner reticles */}
                <div className="pointer-events-none absolute inset-4">
                  <div className="absolute left-0 top-0 h-5 w-5 border-l-2 border-t-2 border-cyan-400/80" />
                  <div className="absolute right-0 top-0 h-5 w-5 border-r-2 border-t-2 border-cyan-400/80" />
                  <div className="absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-cyan-400/80" />
                  <div className="absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-cyan-400/80" />
                </div>
                {!cameraReady && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#060C16]/85 p-4 text-center">
                    <Camera className="mb-2 h-7 w-7 text-cyan-400/70" />
                    <p className="text-xs text-slate-300">
                      {cameraError || 'Initializing iPhone camera viewfinder...'}
                    </p>
                  </div>
                )}
              </>
            )}

            {!capturedPreview && cameraReady && (
              <button
                type="button"
                onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                className="absolute right-3 top-3 flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-white/20 bg-black/60 text-white backdrop-blur-md hover:bg-black/80"
                title="Flip camera"
                aria-label="Flip front or rear camera"
              >
                <FlipHorizontal2 className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Optional Question */}
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Optional: Ask MOE something specific (e.g. 'Is the puff ink cracked or centered?')"
            className="w-full rounded-xl border border-[#24324B] bg-[#111827] px-3.5 py-2.5 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
          />

          {/* Capture Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {!capturedPreview ? (
              <>
                <button
                  type="button"
                  onClick={handleSnapFromLiveCamera}
                  disabled={!cameraReady || analyzing}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" />
                  Ask MOE to Inspect Live Frame
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#24324B] bg-[#111827] px-4 py-2.5 text-xs font-medium text-slate-200 hover:border-cyan-500/60"
                >
                  <ImagePlus className="h-4 w-4 text-cyan-400" />
                  Capture / Upload Photo
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#24324B] bg-[#111827] px-4 py-2.5 text-xs font-medium text-slate-200 hover:border-cyan-500/60"
                >
                  <Camera className="h-4 w-4 text-cyan-400" />
                  Scan Another Item
                </button>
                {result?.spokenReply && (
                  <button
                    type="button"
                    onClick={() => onSpeakText(result.spokenReply)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-cyan-500/20 border border-cyan-500/40 px-4 py-2.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/30"
                  >
                    <Volume2 className="h-4 w-4" />
                    Replay Verdict
                  </button>
                )}
              </>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleFilePicked}
              className="hidden"
            />
          </div>

          {analyzing && (
            <div className="flex items-center justify-center gap-2.5 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-4 text-xs text-cyan-200">
              <Loader2 className="h-4 w-4 animate-spin" />
              MOE is analyzing the visual frame...
            </div>
          )}

          {apiError && (
            <div className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              {apiError}
            </div>
          )}

          {result && (
            <div className="space-y-3 rounded-xl border border-cyan-500/30 bg-[#0E1728] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-semibold text-cyan-300">
                  {result.verdict}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const body = [
                      `Verdict: ${result.verdict}`,
                      result.summary,
                      result.issues.length ? `Issues:\n${result.issues.map((i) => `• ${i}`).join('\n')}` : '',
                      result.recommendations.length
                        ? `Recommendations:\n${result.recommendations.map((r) => `• ${r}`).join('\n')}`
                        : '',
                    ]
                      .filter(Boolean)
                      .join('\n\n');
                    onSaveToVault(`Vision QC: ${result.verdict}`, body);
                    setSavedToast(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324B] bg-[#161F30] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-cyan-500/60"
                >
                  {savedToast ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      Saved to Vault
                    </>
                  ) : (
                    <>
                      <FileText className="h-3.5 w-3.5 text-cyan-400" />
                      Save to Vault
                    </>
                  )}
                </button>
              </div>
              <p className="text-xs leading-relaxed text-slate-200">{result.summary}</p>
              {result.issues.length > 0 && (
                <div>
                  <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                    Flagged Details
                  </h4>
                  <ul className="space-y-1 text-xs text-slate-300">
                    {result.issues.map((issue, idx) => (
                      <li key={idx} className="flex gap-2">
                        <span className="text-amber-400">•</span>
                        <span>{issue}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {result.recommendations.length > 0 && (
                <div>
                  <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                    Recommended Next Steps
                  </h4>
                  <ul className="space-y-1 text-xs text-slate-300">
                    {result.recommendations.map((rec, idx) => (
                      <li key={idx} className="flex gap-2">
                        <span className="text-emerald-400">•</span>
                        <span>{rec}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
