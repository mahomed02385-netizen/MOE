import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  ImagePlus,
  Layers,
  Palette,
  Send,
  Sliders,
} from 'lucide-react';
import { buildWhatsAppLink } from '../services/localVault';

type GarmentSilhouette = 'boxy_tee' | 'hoodie' | 'crewneck' | 'tote';
type PlacementPreset = 'center_chest' | 'left_chest' | 'oversized_back' | 'full_front';
type BlendOption = 'normal' | 'knockout_white' | 'multiply';

interface GarmentMockupComposerProps {
  initialArtworkUrl: string | null;
  initialArtworkName?: string;
  businessName?: string;
  defaultClientPhone?: string;
  onLogSignal: (eventType: string, summary: string) => void;
}

const COLORWAYS: Array<{ name: string; hex: string; isDark: boolean }> = [
  { name: 'Washed Black', hex: '#1B1D21', isDark: true },
  { name: 'Vintage Charcoal', hex: '#34383F', isDark: true },
  { name: 'Ecru / Off-White', hex: '#EFECE6', isDark: false },
  { name: 'Optic White', hex: '#F9FAFB', isDark: false },
  { name: 'Heather Ash', hex: '#C7CCD1', isDark: false },
  { name: 'Forest Pine', hex: '#1F3A2E', isDark: true },
  { name: 'Deep Navy', hex: '#18263C', isDark: true },
  { name: 'Oxblood Burgundy', hex: '#581F29', isDark: true },
  { name: 'Desert Sand', hex: '#C8B8A2', isDark: false },
  { name: 'Cobalt Slate', hex: '#284A7E', isDark: true },
];

const PLACEMENT_CONFIG: Record<
  PlacementPreset,
  { label: string; defaultScale: number; defaultY: number; defaultX: number }
> = {
  center_chest: { label: 'Center Chest', defaultScale: 0.34, defaultY: 0.41, defaultX: 0.5 },
  left_chest: { label: 'Left Chest Logo', defaultScale: 0.14, defaultY: 0.34, defaultX: 0.6 },
  oversized_back: { label: 'Oversized Back', defaultScale: 0.43, defaultY: 0.46, defaultX: 0.5 },
  full_front: { label: 'Full Front Graphic', defaultScale: 0.45, defaultY: 0.48, defaultX: 0.5 },
};

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function shadeHex(hex: string, factor: number): string {
  const { r, g, b } = hexToRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `rgb(${clamp(r * factor)}, ${clamp(g * factor)}, ${clamp(b * factor)})`;
}

function drawGarmentShape(
  ctx: CanvasRenderingContext2D,
  silhouette: GarmentSilhouette,
  hex: string,
  w: number,
  h: number
) {
  const baseFill = hex;
  const darkEdge = shadeHex(hex, 0.72);
  const softShadow = shadeHex(hex, 0.84);
  const softHighlight = shadeHex(hex, 1.12);

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 14;

  const grad = ctx.createLinearGradient(w * 0.18, h * 0.12, w * 0.84, h * 0.88);
  grad.addColorStop(0, softHighlight);
  grad.addColorStop(0.42, baseFill);
  grad.addColorStop(1, softShadow);

  ctx.fillStyle = grad;
  ctx.strokeStyle = darkEdge;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';

  if (silhouette === 'boxy_tee') {
    ctx.beginPath();
    ctx.moveTo(w * 0.37, h * 0.15);
    ctx.quadraticCurveTo(w * 0.5, h * 0.215, w * 0.63, h * 0.15);
    ctx.lineTo(w * 0.76, h * 0.2);
    ctx.lineTo(w * 0.91, h * 0.36);
    ctx.lineTo(w * 0.8, h * 0.47);
    ctx.lineTo(w * 0.73, h * 0.4);
    ctx.lineTo(w * 0.74, h * 0.86);
    ctx.quadraticCurveTo(w * 0.5, h * 0.885, w * 0.26, h * 0.86);
    ctx.lineTo(w * 0.27, h * 0.4);
    ctx.lineTo(w * 0.2, h * 0.47);
    ctx.lineTo(w * 0.09, h * 0.36);
    ctx.lineTo(w * 0.24, h * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();

    // Ribbed crew collar
    ctx.beginPath();
    ctx.moveTo(w * 0.36, h * 0.155);
    ctx.quadraticCurveTo(w * 0.5, h * 0.235, w * 0.64, h * 0.155);
    ctx.strokeStyle = darkEdge;
    ctx.lineWidth = 6;
    ctx.stroke();

    // Subtle sleeve seams & bottom hem stitch
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(w * 0.27, h * 0.835);
    ctx.quadraticCurveTo(w * 0.5, h * 0.858, w * 0.73, h * 0.835);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (silhouette === 'hoodie') {
    // Hood behind collar
    ctx.beginPath();
    ctx.moveTo(w * 0.35, h * 0.18);
    ctx.quadraticCurveTo(w * 0.32, h * 0.06, w * 0.5, h * 0.055);
    ctx.quadraticCurveTo(w * 0.68, h * 0.06, w * 0.65, h * 0.18);
    ctx.closePath();
    ctx.fillStyle = softShadow;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();

    // Main boxy hoodie body + dropped long sleeves
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(w * 0.36, h * 0.17);
    ctx.quadraticCurveTo(w * 0.5, h * 0.24, w * 0.64, h * 0.17);
    ctx.lineTo(w * 0.79, h * 0.22);
    ctx.lineTo(w * 0.91, h * 0.76);
    ctx.lineTo(w * 0.82, h * 0.78);
    ctx.lineTo(w * 0.74, h * 0.44);
    ctx.lineTo(w * 0.74, h * 0.86);
    ctx.quadraticCurveTo(w * 0.5, h * 0.885, w * 0.26, h * 0.86);
    ctx.lineTo(w * 0.26, h * 0.44);
    ctx.lineTo(w * 0.18, h * 0.78);
    ctx.lineTo(w * 0.09, h * 0.76);
    ctx.lineTo(w * 0.21, h * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Kangaroo pocket
    ctx.fillStyle = softShadow;
    ctx.beginPath();
    ctx.moveTo(w * 0.35, h * 0.63);
    ctx.lineTo(w * 0.65, h * 0.63);
    ctx.lineTo(w * 0.69, h * 0.78);
    ctx.lineTo(w * 0.31, h * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = darkEdge;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Ribbed waist hem
    ctx.fillStyle = softShadow;
    ctx.fillRect(w * 0.265, h * 0.815, w * 0.47, h * 0.045);

    // Drawstrings
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.45, h * 0.21);
    ctx.lineTo(w * 0.44, h * 0.32);
    ctx.moveTo(w * 0.55, h * 0.21);
    ctx.lineTo(w * 0.56, h * 0.32);
    ctx.stroke();
  } else if (silhouette === 'crewneck') {
    ctx.beginPath();
    ctx.moveTo(w * 0.37, h * 0.15);
    ctx.quadraticCurveTo(w * 0.5, h * 0.22, w * 0.63, h * 0.15);
    ctx.lineTo(w * 0.79, h * 0.21);
    ctx.lineTo(w * 0.91, h * 0.76);
    ctx.lineTo(w * 0.82, h * 0.78);
    ctx.lineTo(w * 0.74, h * 0.43);
    ctx.lineTo(w * 0.74, h * 0.86);
    ctx.quadraticCurveTo(w * 0.5, h * 0.88, w * 0.26, h * 0.86);
    ctx.lineTo(w * 0.26, h * 0.43);
    ctx.lineTo(w * 0.18, h * 0.78);
    ctx.lineTo(w * 0.09, h * 0.76);
    ctx.lineTo(w * 0.21, h * 0.21);
    ctx.closePath();
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();

    // Thick ribbed collar + V-gusset
    ctx.strokeStyle = darkEdge;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(w * 0.365, h * 0.155);
    ctx.quadraticCurveTo(w * 0.5, h * 0.23, w * 0.635, h * 0.155);
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.47, h * 0.205);
    ctx.lineTo(w * 0.5, h * 0.25);
    ctx.lineTo(w * 0.53, h * 0.205);
    ctx.stroke();

    // Ribbed hem
    ctx.fillStyle = softShadow;
    ctx.fillRect(w * 0.265, h * 0.815, w * 0.47, h * 0.045);
  } else {
    // Heavyweight Canvas Tote Bag
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = baseFill;
    ctx.lineWidth = 18;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.36, h * 0.32);
    ctx.bezierCurveTo(w * 0.36, h * 0.08, w * 0.64, h * 0.08, w * 0.64, h * 0.32);
    ctx.stroke();
    ctx.strokeStyle = darkEdge;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(w * 0.24, h * 0.31, w * 0.52, h * 0.55, 14);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = darkEdge;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Subtle fabric fold shading for photoreal depth
  const foldGrad = ctx.createRadialGradient(w * 0.46, h * 0.42, w * 0.04, w * 0.5, h * 0.5, w * 0.36);
  foldGrad.addColorStop(0, 'rgba(255,255,255,0.06)');
  foldGrad.addColorStop(0.65, 'rgba(0,0,0,0)');
  foldGrad.addColorStop(1, 'rgba(0,0,0,0.14)');
  ctx.fillStyle = foldGrad;
  ctx.fillRect(w * 0.2, h * 0.16, w * 0.6, h * 0.72);

  ctx.restore();
}

export function GarmentMockupComposer({
  initialArtworkUrl,
  initialArtworkName,
  businessName,
  defaultClientPhone = '',
  onLogSignal,
}: GarmentMockupComposerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadRef = useRef<HTMLInputElement | null>(null);

  const [artworkUrl, setArtworkUrl] = useState<string | null>(initialArtworkUrl);
  const [artworkName, setArtworkName] = useState<string>(initialArtworkName || '');
  const [silhouette, setSilhouette] = useState<GarmentSilhouette>('boxy_tee');
  const [colorHex, setColorHex] = useState<string>('#1B1D21');
  const [colorName, setColorName] = useState<string>('Washed Black');
  const [placement, setPlacement] = useState<PlacementPreset>('center_chest');
  const [scale, setScale] = useState<number>(0.34);
  const [offsetY, setOffsetY] = useState<number>(0.41);
  const [offsetX, setOffsetX] = useState<number>(0.5);
  const [blendMode, setBlendMode] = useState<BlendOption>('normal');
  const [clientPhone, setClientPhone] = useState<string>(defaultClientPhone);
  const [proofLabel, setProofLabel] = useState<string>('Client Visual Proof v1');
  const [loadedImage, setLoadedImage] = useState<HTMLImageElement | null>(null);

  // Sync if user uploaded artwork on the Inspector tab
  useEffect(() => {
    if (initialArtworkUrl && !artworkUrl) {
      setArtworkUrl(initialArtworkUrl);
      if (initialArtworkName) setArtworkName(initialArtworkName);
    }
  }, [artworkUrl, initialArtworkName, initialArtworkUrl]);

  useEffect(() => {
    if (!artworkUrl) {
      setLoadedImage(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => setLoadedImage(img);
    img.src = artworkUrl;
  }, [artworkUrl]);

  const handlePlacementPreset = (preset: PlacementPreset) => {
    setPlacement(preset);
    const cfg = PLACEMENT_CONFIG[preset];
    setScale(cfg.defaultScale);
    setOffsetY(cfg.defaultY);
    setOffsetX(cfg.defaultX);
  };

  // Render mockup canvas whenever settings change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 900;
    const H = 1000;
    canvas.width = W;
    canvas.height = H;

    // Studio slate backdrop
    const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.42, 60, W * 0.5, H * 0.5, W * 0.72);
    bgGrad.addColorStop(0, '#1A2438');
    bgGrad.addColorStop(1, '#090E18');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle studio grid floor hairline
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 60; x < W; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 60; y < H; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Draw realistic garment silhouette
    drawGarmentShape(ctx, silhouette, colorHex, W, H);

    // Composite graphic artwork onto garment
    if (loadedImage) {
      const maxW = W * scale;
      const ratio = loadedImage.height / Math.max(1, loadedImage.width);
      const drawW = maxW;
      const drawH = Math.min(H * 0.44, maxW * ratio);
      const cx = W * offsetX - drawW / 2;
      const cy = H * offsetY - drawH / 2;

      ctx.save();
      if (blendMode === 'knockout_white') {
        // Remove near-white background pixels cleanly via offscreen canvas
        const off = document.createElement('canvas');
        off.width = Math.max(1, Math.round(drawW));
        off.height = Math.max(1, Math.round(drawH));
        const octx = off.getContext('2d');
        if (octx) {
          octx.drawImage(loadedImage, 0, 0, off.width, off.height);
          try {
            const imgData = octx.getImageData(0, 0, off.width, off.height);
            const d = imgData.data;
            for (let i = 0; i < d.length; i += 4) {
              const r = d[i];
              const g = d[i + 1];
              const b = d[i + 2];
              if (r > 235 && g > 235 && b > 235) {
                d[i + 3] = 0;
              }
            }
            octx.putImageData(imgData, 0, 0);
          } catch {
            // fallback if tainted
          }
          ctx.drawImage(off, cx, cy, drawW, drawH);
        }
      } else {
        if (blendMode === 'multiply') {
          ctx.globalCompositeOperation = 'multiply';
        }
        ctx.drawImage(loadedImage, cx, cy, drawW, drawH);
      }
      ctx.restore();
    } else {
      // Clean placement guide frame when no graphic uploaded yet
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 216, 255, 0.45)';
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2;
      const boxW = W * scale;
      const boxH = boxW * 0.9;
      ctx.strokeRect(W * offsetX - boxW / 2, H * offsetY - boxH / 2, boxW, boxH);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
      ctx.font = '600 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('UPLOAD ARTWORK TO PREVIEW', W * offsetX, H * offsetY);
      ctx.restore();
    }

    // Clean Proof Footer Bar inside exported PNG
    ctx.fillStyle = 'rgba(9, 13, 22, 0.85)';
    ctx.fillRect(0, H - 72, W, 72);
    ctx.strokeStyle = 'rgba(56, 232, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, H - 72);
    ctx.lineTo(W, H - 72);
    ctx.stroke();

    ctx.fillStyle = '#E2E8F0';
    ctx.font = '600 18px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      `${businessName || 'Apparel Studio'} · ${proofLabel || 'Visual Mockup Proof'}`,
      32,
      H - 38
    );

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 15px monospace';
    const garLabel =
      silhouette === 'boxy_tee'
        ? 'Boxy Heavyweight Tee'
        : silhouette === 'hoodie'
          ? 'Oversized Hoodie'
          : silhouette === 'crewneck'
            ? 'Heavy Crewneck'
            : 'Canvas Tote';
    ctx.fillText(
      `${garLabel} · ${colorName} (${colorHex.toUpperCase()}) · ${PLACEMENT_CONFIG[placement].label}`,
      32,
      H - 16
    );
  }, [
    businessName,
    blendMode,
    colorHex,
    colorName,
    loadedImage,
    offsetX,
    offsetY,
    placement,
    proofLabel,
    scale,
    silhouette,
  ]);

  const handleUploadArtwork = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setArtworkName(file.name);
    const reader = new FileReader();
    reader.onload = () => setArtworkUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDownloadProof = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    const slug = (artworkName || silhouette).replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    a.download = `moe-mockup-${slug}-${colorName.toLowerCase().replace(/\s+/g, '-')}.png`;
    a.click();
    onLogSignal('studio_mockup_export', `Exported ${silhouette} mockup proof (${colorName})`);
  };

  const waProofText = `Hi! Here is your ${colorName} ${
    silhouette === 'boxy_tee'
      ? 'Boxy Heavyweight Tee'
      : silhouette === 'hoodie'
        ? 'Oversized Hoodie'
        : silhouette === 'crewneck'
          ? 'Crewneck Sweatshirt'
          : 'Canvas Tote'
  } mockup proof (${PLACEMENT_CONFIG[placement].label} placement). Please check sizing & placement and reply APPROVED to lock in production.`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Interactive Mockup Controls */}
      <div className="lg:col-span-5 rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Instant Garment Mockup Composer</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Preview colorways, placements &amp; scale locally in real time—export a client-ready PNG proof in 1 tap.
            </p>
          </div>
        </div>

        <input
          ref={uploadRef}
          type="file"
          accept="image/*"
          onChange={handleUploadArtwork}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => uploadRef.current?.click()}
          className="w-full min-h-[44px] rounded-lg border border-dashed border-[#2B3B58] bg-[#121A2C] px-4 py-2.5 text-xs font-medium text-slate-200 hover:border-[#00D8FF]/60 flex items-center justify-center gap-2 transition"
        >
          <ImagePlus className="h-4 w-4 text-[#00D8FF]" />
          {artworkUrl ? `Replace Artwork (${artworkName || 'Loaded'})` : 'Upload Logo / Graphic (PNG or JPG)'}
        </button>

        {/* Garment Silhouette */}
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5 text-[#00D8FF]" />
            Garment Silhouette
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {(
              [
                ['boxy_tee', 'Boxy Tee'],
                ['hoodie', 'Hoodie'],
                ['crewneck', 'Crewneck'],
                ['tote', 'Tote Bag'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSilhouette(id)}
                className={`min-h-[40px] rounded-lg border px-2.5 py-2 text-xs font-medium transition whitespace-nowrap ${
                  silhouette === id
                    ? 'border-[#00D8FF] bg-[#00D8FF]/15 text-[#00D8FF]'
                    : 'border-[#1F2A3E] bg-[#121A2C] text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Garment Colorway Swatches */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400 flex items-center gap-1.5">
              <Palette className="h-3.5 w-3.5 text-[#00D8FF]" />
              Colorway: <span className="text-slate-200">{colorName}</span>
            </span>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
              Custom
              <input
                type="color"
                value={colorHex}
                onChange={(e) => {
                  setColorHex(e.target.value);
                  setColorName('Custom Color');
                }}
                className="h-6 w-7 cursor-pointer rounded border border-[#24324B] bg-transparent"
              />
            </label>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {COLORWAYS.map((c) => (
              <button
                key={c.name}
                type="button"
                onClick={() => {
                  setColorHex(c.hex);
                  setColorName(c.name);
                }}
                title={c.name}
                className={`flex flex-col items-center gap-1 rounded-lg border p-1.5 transition ${
                  colorHex.toLowerCase() === c.hex.toLowerCase()
                    ? 'border-[#00D8FF] bg-[#121A2C]'
                    : 'border-[#1F2A3E] bg-[#0E1525] hover:border-slate-600'
                }`}
              >
                <span
                  className="h-6 w-full rounded border border-white/15"
                  style={{ backgroundColor: c.hex }}
                />
                <span className="text-[10px] text-slate-300 truncate w-full text-center">
                  {c.name.split(' ')[0]}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Placement Presets */}
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-400">Print Placement</span>
          <div className="grid grid-cols-2 gap-1.5">
            {(Object.keys(PLACEMENT_CONFIG) as PlacementPreset[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => handlePlacementPreset(key)}
                className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  placement === key
                    ? 'border-[#00D8FF] bg-[#00D8FF]/15 text-[#00D8FF]'
                    : 'border-[#1F2A3E] bg-[#121A2C] text-slate-400 hover:text-slate-200'
                }`}
              >
                {PLACEMENT_CONFIG[key].label}
              </button>
            ))}
          </div>
        </div>

        {/* Fine Adjustments */}
        <div className="space-y-3 rounded-lg border border-[#1F2A3E] bg-[#121A2C] p-3">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Sliders className="h-3.5 w-3.5 text-[#00D8FF]" />
              Print Scale
            </span>
            <span className="font-mono tabular-nums text-[#00D8FF]">{Math.round(scale * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.1}
            max={0.52}
            step={0.01}
            value={scale}
            onChange={(e) => setScale(Number(e.target.value))}
            className="w-full accent-[#00D8FF]"
          />

          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Vertical Position</span>
            <span className="font-mono tabular-nums text-slate-400">{Math.round(offsetY * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.28}
            max={0.68}
            step={0.01}
            value={offsetY}
            onChange={(e) => setOffsetY(Number(e.target.value))}
            className="w-full accent-[#00D8FF]"
          />

          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Artwork Background Mode</span>
            <select
              value={blendMode}
              onChange={(e) => setBlendMode(e.target.value as BlendOption)}
              className="rounded border border-[#24324B] bg-[#0B111E] px-2 py-1 text-[11px] text-slate-200 outline-none"
            >
              <option value="normal">Normal (Transparent PNG)</option>
              <option value="knockout_white">Knock Out White BG</option>
              <option value="multiply">Multiply (Light Garments)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <input
            type="text"
            value={proofLabel}
            onChange={(e) => setProofLabel(e.target.value)}
            placeholder="Proof label (e.g. Drop 04 Back)"
            className="min-h-[40px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#00D8FF]"
          />
          <input
            type="tel"
            value={clientPhone}
            onChange={(e) => setClientPhone(e.target.value)}
            placeholder="Client WhatsApp (optional)"
            className="min-h-[40px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#00D8FF]"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleDownloadProof}
            className="flex-1 min-h-[44px] rounded-lg bg-[#00D8FF] px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-[#38E2FF] inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            Download PNG Proof
          </button>
          <a
            href={buildWhatsAppLink(clientPhone, waProofText)}
            target="_blank"
            rel="noreferrer"
            className="flex-1 min-h-[44px] rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Send className="h-3.5 w-3.5" />
            Send Approval on WhatsApp
          </a>
        </div>
      </div>

      {/* Right: Live High-Res Studio Canvas Preview */}
      <div className="lg:col-span-7 rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 sm:p-5 flex flex-col items-center justify-center">
        <canvas
          ref={canvasRef}
          className="w-full max-w-[520px] h-auto rounded-xl border border-[#1F2A3E] shadow-2xl"
        />
      </div>
    </div>
  );
}
