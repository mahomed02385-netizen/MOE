import { useState } from 'react';
import { Printer, X } from 'lucide-react';
import type { ApparelCritiqueResult } from '../types';

interface TechPackPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  businessName: string;
  ownerName: string;
  artworkPreviewUrl: string | null;
  artworkFileName: string;
  garmentType: string;
  fabricColor: string;
  critique: ApparelCritiqueResult;
}

const DEFAULT_SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'];

export function TechPackPrintModal({
  isOpen,
  onClose,
  businessName,
  ownerName,
  artworkPreviewUrl,
  artworkFileName,
  garmentType,
  fabricColor,
  critique,
}: TechPackPrintModalProps) {
  const [styleCode, setStyleCode] = useState(`TP-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 899))}`);
  const [clientName, setClientName] = useState('');
  const [sizeRun, setSizeRun] = useState<Record<string, number>>({
    XS: 0,
    S: 15,
    M: 30,
    L: 30,
    XL: 20,
    '2XL': 5,
    '3XL': 0,
  });

  if (!isOpen) return null;

  const totalUnits = Object.values(sizeRun).reduce((sum, n) => sum + (Number(n) || 0), 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4"
      onClick={onClose}
    >
      <div
        className="my-6 w-full max-w-3xl rounded-xl bg-white p-6 sm:p-8 text-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Editable top bar (hidden when printing) */}
        <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="font-medium text-slate-600">
              Style Code:
              <input
                type="text"
                value={styleCode}
                onChange={(e) => setStyleCode(e.target.value)}
                className="ml-1.5 w-32 rounded border border-slate-300 bg-white px-2 py-1 font-mono text-xs text-slate-900"
              />
            </label>
            <label className="font-medium text-slate-600">
              Client:
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Client / Brand"
                className="ml-1.5 w-36 rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900"
              />
            </label>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-200"
              aria-label="Close tech pack preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Factory Tech-Pack Document */}
        <div className="border-b-2 border-slate-900 pb-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">
              Apparel Production Tech-Pack Spec Sheet
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-slate-900">
              {businessName || 'Design & Apparel Studio'}
            </h2>
            {ownerName && <p className="text-xs text-slate-600">Prepared by {ownerName}</p>}
          </div>
          <div className="text-right font-mono text-xs">
            <p className="text-base font-bold text-slate-900">{styleCode}</p>
            <p className="text-slate-500">Date: {new Date().toISOString().slice(0, 10)}</p>
            {clientName && <p className="text-slate-700 font-sans font-semibold mt-0.5">Client: {clientName}</p>}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-12 gap-5">
          {/* Artwork Reference Box */}
          <div className="sm:col-span-5 rounded-lg border border-slate-200 bg-slate-50 p-3 flex flex-col items-center justify-center">
            {artworkPreviewUrl ? (
              <img
                src={artworkPreviewUrl}
                alt="Tech pack artwork reference"
                className="max-h-56 w-auto object-contain rounded"
              />
            ) : (
              <div className="py-16 text-xs text-slate-400">No artwork image attached</div>
            )}
            <p className="mt-2 text-[11px] font-mono text-slate-500 truncate max-w-full">
              File: {artworkFileName || 'Uploaded Graphic'}
            </p>
          </div>

          {/* Core Production Specs */}
          <div className="sm:col-span-7 space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded border border-slate-200 p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Garment Style</p>
                <p className="mt-0.5 font-semibold text-slate-900">{garmentType}</p>
              </div>
              <div className="rounded border border-slate-200 p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Colorway</p>
                <p className="mt-0.5 font-semibold text-slate-900">{fabricColor || 'TBD'}</p>
              </div>
              <div className="rounded border border-slate-200 p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Fabric Weight (GSM)</p>
                <p className="mt-0.5 font-semibold text-slate-900">{critique.recommendedFabricGsm}</p>
              </div>
              <div className="rounded border border-slate-200 p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Decoration Method</p>
                <p className="mt-0.5 font-semibold text-slate-900">{critique.recommendedMethod}</p>
              </div>
            </div>

            <div className="rounded border border-slate-200 p-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Color Separations &amp; Palette ({critique.estimatedColorCount} screen/color estimate)
              </p>
              <p className="mt-0.5 text-slate-800">{critique.colorPaletteSummary}</p>
            </div>

            <div className="rounded border border-slate-200 p-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Print Placement &amp; Dimensions
              </p>
              <p className="mt-0.5 text-slate-800">{critique.placementGuidance}</p>
            </div>
          </div>
        </div>

        {/* Size Breakdown Table */}
        <div className="mt-5">
          <div className="flex items-center justify-between mb-1.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Size Ratio &amp; Quantity Breakdown
            </h3>
            <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
              Total Run: {totalUnits} pcs
            </span>
          </div>
          <div className="grid grid-cols-7 border border-slate-300 rounded overflow-hidden text-center text-xs">
            {DEFAULT_SIZES.map((sz) => (
              <div key={sz} className="border-r last:border-r-0 border-slate-300">
                <div className="bg-slate-100 py-1 font-mono font-bold text-slate-700 border-b border-slate-300">
                  {sz}
                </div>
                <input
                  type="number"
                  min={0}
                  value={sizeRun[sz] ?? 0}
                  onChange={(e) =>
                    setSizeRun((prev) => ({ ...prev, [sz]: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full py-1.5 text-center font-mono tabular-nums text-slate-900 focus:bg-cyan-50 focus:outline-none"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Detailed Production Notes */}
        <div className="mt-5 space-y-3 text-xs">
          <div className="rounded border border-slate-200 p-3">
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Production &amp; Construction Specification
            </h3>
            <p className="mt-1 whitespace-pre-wrap leading-relaxed text-slate-800">
              {critique.techPackSummary}
            </p>
          </div>

          {(critique.risks.length > 0 || critique.improvements.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded border border-slate-200 p-3">
                <h4 className="text-[10px] font-bold uppercase tracking-wider text-amber-700">
                  QC &amp; Print Watchpoints
                </h4>
                <ul className="mt-1 space-y-0.5 text-slate-700">
                  {critique.risks.map((r, i) => (
                    <li key={i}>• {r}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded border border-slate-200 p-3">
                <h4 className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  Pre-Press Checklist
                </h4>
                <ul className="mt-1 space-y-0.5 text-slate-700">
                  {critique.improvements.map((imp, i) => (
                    <li key={i}>• {imp}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Sign-Off Strip */}
        <div className="mt-6 grid grid-cols-2 gap-6 border-t border-slate-300 pt-4 text-[11px] text-slate-600">
          <div>
            <p className="font-semibold text-slate-800">Client Proof Approval</p>
            <div className="mt-5 border-b border-slate-400" />
            <p className="mt-1">Signature &amp; Date</p>
          </div>
          <div>
            <p className="font-semibold text-slate-800">Production QC Sign-Off</p>
            <div className="mt-5 border-b border-slate-400" />
            <p className="mt-1">Print Master / Factory Lead</p>
          </div>
        </div>
      </div>
    </div>
  );
}
