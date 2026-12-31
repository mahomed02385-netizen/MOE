import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  Calculator,
  CheckCircle2,
  ClipboardCopy,
  FileText,
  ImagePlus,
  Layers,
  Loader2,
  PhoneCall,
  Plus,
  Printer,
  Receipt,
  Send,
  Shirt,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import type {
  ApparelCritiqueResult,
  LocalWorkspaceState,
  SupplierBlankItem,
  VaultFolder,
} from '../types';
import {
  buildTelLink,
  buildWhatsAppLink,
  createId,
  formatCurrency,
  formatEftBankingBlock,
} from '../services/localVault';
import { GarmentMockupComposer } from './GarmentMockupComposer';
import { TechPackPrintModal } from './TechPackPrintModal';
import { ClientQuoteApprovalModal } from './ClientQuoteApprovalModal';

interface DesignApparelStudioViewProps {
  state: LocalWorkspaceState;
  onSaveTechPackToVault: (note: { title: string; folder: VaultFolder; content: string }) => void;
  onCreateInvoiceFromQuote: (payload: {
    clientName: string;
    clientPhone: string;
    itemName: string;
    qty: number;
    unitPrice: number;
    notes: string;
  }) => void;
  onAddSupplier: (supplier: SupplierBlankItem) => void;
  onDeleteSupplier: (id: string) => void;
  onLogSignal: (eventType: string, summary: string) => void;
  onSpeakText: (text: string) => void;
}

const GARMENT_PRESETS = [
  'Oversized Heavyweight Tee (240–280gsm)',
  'Boxy Heavyweight Hoodie (400–500gsm)',
  'Zip Hoodie / Sweatshirt',
  'Tracksuit / Joggers Set',
  'Structured Cap / Beanie',
  'Custom Cut & Sew Garment',
];

const PRINT_METHODS = [
  'Auto-Recommend',
  'Screen Print (Plastisol)',
  'Puff Screen Print',
  'DTF Transfer',
  'Direct-to-Garment (DTG)',
  'Flat / 3D Embroidery',
];

const MOQ_PRESETS = [25, 50, 100, 250, 500];

export default function DesignApparelStudioView({
  state,
  onSaveTechPackToVault,
  onCreateInvoiceFromQuote,
  onAddSupplier,
  onDeleteSupplier,
  onLogSignal,
  onSpeakText,
}: DesignApparelStudioViewProps) {
  const [activeTab, setActiveTab] = useState<'inspector' | 'mockup' | 'costing' | 'suppliers'>('inspector');

  // Artwork Inspector state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string>('');
  const [imageMimeType, setImageMimeType] = useState<string>('image/png');
  const [fileName, setFileName] = useState<string>('');
  const [garmentType, setGarmentType] = useState<string>(GARMENT_PRESETS[0]);
  const [printMethod, setPrintMethod] = useState<string>('Auto-Recommend');
  const [fabricColor, setFabricColor] = useState<string>('Washed Black');
  const [designerNotes, setDesignerNotes] = useState<string>('');
  const [clientWhatsApp, setClientWhatsApp] = useState<string>('');
  const [isInspecting, setIsInspecting] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [critique, setCritique] = useState<ApparelCritiqueResult | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [showTechPackPdf, setShowTechPackPdf] = useState(false);

  // Apparel Costing & Margin Calculator state
  const [projectName, setProjectName] = useState<string>('420gsm Boxy Hoodie — Puff Back Print');
  const [quoteClientName, setQuoteClientName] = useState<string>('');
  const [quoteClientPhone, setQuoteClientPhone] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(100);
  const [blankCost, setBlankCost] = useState<number>(260);
  const [printCost, setPrintCost] = useState<number>(75);
  const [trimPackCost, setTrimPackCost] = useState<number>(30);
  const [setupFee, setSetupFee] = useState<number>(1650);
  const [targetMarginPct, setTargetMarginPct] = useState<number>(45);
  const [includeVat, setIncludeVat] = useState<boolean>(() => Boolean(state.settings.vatEnabled));
  const [showQuoteApproval, setShowQuoteApproval] = useState<boolean>(false);
  const [costingFeedback, setCostingFeedback] = useState<string | null>(null);

  // Supplier Blank Price Book state
  const [supName, setSupName] = useState('');
  const [supGarment, setSupGarment] = useState('');
  const [supGsm, setSupGsm] = useState('420gsm French Terry');
  const [supUnitCost, setSupUnitCost] = useState('225.00');
  const [supMoq, setSupMoq] = useState('50');
  const [supLeadDays, setSupLeadDays] = useState('7');
  const [supPhone, setSupPhone] = useState('');
  const [supNotes, setSupNotes] = useState('');

  const currency = state.settings.currency || 'ZAR';
  const suppliers = state.suppliers || [];

  const handleArtworkFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setImageMimeType(file.type || 'image/png');
    setCritique(null);
    setInspectError(null);
    setSavedNotice(null);

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setPreviewUrl(dataUrl);
      const commaIdx = dataUrl.indexOf(',');
      setImageBase64(commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const handleRunInspection = async () => {
    if (!imageBase64) {
      setInspectError('Upload a client logo, graphic file, or garment mockup first.');
      return;
    }
    setIsInspecting(true);
    setInspectError(null);
    setSavedNotice(null);
    try {
      const res = await fetch('/api/studio/critique', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType: imageMimeType,
          garmentType,
          printMethod,
          fabricColor,
          notes: designerNotes,
          businessName: state.settings.businessName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Artwork inspection failed.');
      setCritique(data as ApparelCritiqueResult);
      onLogSignal('studio_critique', `Inspected artwork (${fileName || garmentType}) — score ${data.printReadinessScore}/100`);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Unable to analyze artwork.');
    } finally {
      setIsInspecting(false);
    }
  };

  const handleSaveTechPack = () => {
    if (!critique) return;
    const title = `Tech Pack: ${fileName ? fileName.replace(/\.[^.]+$/, '') : garmentType} (${fabricColor || 'Custom'})`;
    const content = [
      `Garment: ${garmentType}`,
      `Colorway: ${fabricColor || 'TBD'}`,
      `Recommended Method: ${critique.recommendedMethod}`,
      `Estimated Color Separations: ${critique.estimatedColorCount} (${critique.colorPaletteSummary})`,
      `Recommended Fabric Weight: ${critique.recommendedFabricGsm}`,
      `Placement Guidance: ${critique.placementGuidance}`,
      `Print-Readiness Score: ${critique.printReadinessScore}/100 (${critique.verdict.replace(/_/g, ' ')})`,
      '',
      '--- TECH PACK SPEC ---',
      critique.techPackSummary,
      '',
      critique.risks.length > 0 ? `Risks:\n- ${critique.risks.join('\n- ')}` : '',
      critique.improvements.length > 0 ? `Pre-Press Improvements:\n- ${critique.improvements.join('\n- ')}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    onSaveTechPackToVault({ title, folder: 'SOP', content });
    setSavedNotice('Tech-pack saved privately to your Knowledge Vault (SOP folder).');
  };

  const vatRate = state.settings.vatRate ?? 15;

  const costing = useMemo(() => {
    const qty = Math.max(1, Number(quantity) || 1);
    const variableUnit = (Number(blankCost) || 0) + (Number(printCost) || 0) + (Number(trimPackCost) || 0);
    const setupPerUnit = (Number(setupFee) || 0) / qty;
    const landedUnitCost = variableUnit + setupPerUnit;
    const clampedMargin = Math.min(85, Math.max(5, Number(targetMarginPct) || 40));
    const recommendedUnitPrice = landedUnitCost / (1 - clampedMargin / 100);
    const totalProductionCost = landedUnitCost * qty;
    const totalQuoteExclVat = recommendedUnitPrice * qty;
    const vatAmount = includeVat ? totalQuoteExclVat * (vatRate / 100) : 0;
    const totalQuote = totalQuoteExclVat + vatAmount;
    const netProfit = totalQuoteExclVat - totalProductionCost;
    const deposit50 = totalQuote * 0.5;
    return {
      qty,
      landedUnitCost,
      recommendedUnitPrice,
      totalProductionCost,
      totalQuoteExclVat,
      vatAmount,
      totalQuote,
      netProfit,
      deposit50,
      clampedMargin,
    };
  }, [quantity, blankCost, printCost, trimPackCost, setupFee, targetMarginPct, includeVat, vatRate]);

  const autoSizeBreakdown = useMemo(() => {
    const q = costing.qty;
    const s = Math.round(q * 0.15);
    const m = Math.round(q * 0.25);
    const l = Math.round(q * 0.30);
    const xl = Math.round(q * 0.20);
    const xxl = Math.max(0, q - (s + m + l + xl));
    return { XS: 0, S: s, M: m, L: l, XL: xl, '2XL': xxl, '3XL': 0 };
  }, [costing.qty]);

  const quoteWhatsAppText = useMemo(() => {
    const greeting = quoteClientName.trim() ? `Hi ${quoteClientName.trim()},` : 'Hi,';
    const eftBlock = formatEftBankingBlock(state.settings, projectName.slice(0, 24));
    return [
      greeting,
      `Here is your custom apparel production quote for ${projectName || 'your order'}:`,
      `• Quantity: ${costing.qty} units`,
      `• Unit Price (Excl. VAT): ${formatCurrency(costing.recommendedUnitPrice, currency)} / unit`,
      includeVat ? `• Subtotal: ${formatCurrency(costing.totalQuoteExclVat, currency)}` : '',
      includeVat ? `• VAT (${vatRate}%): ${formatCurrency(costing.vatAmount, currency)}` : '',
      `• Total Quote${includeVat ? ' (Incl. VAT)' : ''}: ${formatCurrency(costing.totalQuote, currency)}`,
      `• 50% Production Deposit to lock slot: ${formatCurrency(costing.deposit50, currency)}`,
      eftBlock ? `\n${eftBlock}` : '',
      '',
      'Reply APPROVED with your size breakdown (XS–3XL) and we will prepare the artwork proof and invoice.',
    ]
      .filter(Boolean)
      .join('\n');
  }, [quoteClientName, projectName, costing, currency, includeVat, vatRate, state.settings]);

  const handleCreateInvoice = () => {
    onCreateInvoiceFromQuote({
      clientName: quoteClientName.trim() || 'Apparel Client',
      clientPhone: quoteClientPhone.trim(),
      itemName: `${projectName.trim() || 'Custom Apparel Batch'} (${costing.qty} pcs)`,
      qty: costing.qty,
      unitPrice: Number(costing.recommendedUnitPrice.toFixed(2)),
      notes: `Margin target ${costing.clampedMargin}%.${includeVat ? ` SA VAT (${vatRate}%): ${formatCurrency(costing.vatAmount, currency)}.` : ''} 50% production deposit: ${formatCurrency(costing.deposit50, currency)}.`,
    });
    setCostingFeedback('Draft invoice created in Finance & Billing.');
    onLogSignal('studio_quote_invoice', `Converted apparel quote (${costing.qty} units) to invoice`);
  };

  const handleSaveCostingToVault = () => {
    onSaveTechPackToVault({
      title: `Costing Sheet: ${projectName || 'Custom Apparel'} (${costing.qty} pcs)`,
      folder: 'Pricing',
      content: [
        `Project: ${projectName}`,
        `Client: ${quoteClientName || 'Internal Estimate'}`,
        `Quantity (MOQ): ${costing.qty} units`,
        `Blank / Cut & Sew: ${formatCurrency(blankCost, currency)} / unit`,
        `Print / Embroidery: ${formatCurrency(printCost, currency)} / unit`,
        `Labels & Packaging: ${formatCurrency(trimPackCost, currency)} / unit`,
        `Setup / Screens Fee: ${formatCurrency(setupFee, currency)}`,
        `Landed Unit Cost: ${formatCurrency(costing.landedUnitCost, currency)}`,
        `Wholesale Unit Quote (${costing.clampedMargin}% margin): ${formatCurrency(costing.recommendedUnitPrice, currency)}`,
        `Total Quote: ${formatCurrency(costing.totalQuote, currency)} | Est. Net Profit: ${formatCurrency(costing.netProfit, currency)}`,
      ].join('\n'),
    });
    setCostingFeedback('Costing sheet saved privately to Knowledge Vault (Pricing folder).');
  };

  const handleAddSupplier = () => {
    if (!supName.trim() || !supGarment.trim()) return;
    const item: SupplierBlankItem = {
      id: createId('sup'),
      supplierName: supName.trim(),
      garmentName: supGarment.trim(),
      fabricGsm: supGsm.trim(),
      unitCost: Math.max(0, Number(supUnitCost) || 0),
      currency,
      moq: Math.max(1, Number(supMoq) || 1),
      leadTimeDays: Math.max(1, Number(supLeadDays) || 7),
      whatsappPhone: supPhone.trim(),
      notes: supNotes.trim(),
      createdAt: new Date().toISOString(),
    };
    onAddSupplier(item);
    onLogSignal('supplier_added', `Saved blank supplier ${item.supplierName} — ${item.garmentName}`);
    setSupName('');
    setSupGarment('');
    setSupPhone('');
    setSupNotes('');
  };

  const applySupplierToCosting = (s: SupplierBlankItem) => {
    setProjectName(`${s.fabricGsm ? `${s.fabricGsm} ` : ''}${s.garmentName} (${s.supplierName})`);
    setBlankCost(s.unitCost);
    setQuantity(Math.max(1, s.moq));
    setCostingFeedback(`Loaded ${s.garmentName} from ${s.supplierName} (${formatCurrency(s.unitCost, s.currency || currency)}/unit, MOQ ${s.moq}).`);
    setActiveTab('costing');
  };

  const verdictMeta = critique
    ? critique.verdict === 'ready_for_production'
      ? { label: 'Ready for Production', color: 'text-emerald-400' }
      : critique.verdict === 'needs_minor_tweaks'
        ? { label: 'Needs Minor Pre-Press Tweaks', color: 'text-[#FFB800]' }
        : { label: 'High Risk — Rework Artwork', color: 'text-rose-400' }
    : null;

  return (
    <div className="space-y-5">
      {/* Header & Sub-Navigation */}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-50 flex items-center gap-2">
            <Shirt className="h-5 w-5 text-[#00D8FF]" />
            Design &amp; Apparel Studio
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Inspect artwork print readiness, compose garment mockups, export factory tech-packs, price batches, and track blank suppliers.
          </p>
        </div>

        <div className="flex flex-wrap rounded-lg border border-[#1F2A3E] bg-[#0B111E] p-1 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('inspector')}
            className={`min-h-[42px] flex-1 sm:flex-none px-3.5 py-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
              activeTab === 'inspector'
                ? 'bg-[#121A2C] text-[#00D8FF] border border-[#00D8FF]/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Artwork &amp; Tech-Pack
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mockup')}
            className={`min-h-[42px] flex-1 sm:flex-none px-3.5 py-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
              activeTab === 'mockup'
                ? 'bg-[#121A2C] text-[#00D8FF] border border-[#00D8FF]/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Mockup Studio
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('costing')}
            className={`min-h-[42px] flex-1 sm:flex-none px-3.5 py-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
              activeTab === 'costing'
                ? 'bg-[#121A2C] text-[#00D8FF] border border-[#00D8FF]/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Calculator className="h-3.5 w-3.5" />
            Costing &amp; Margin
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('suppliers')}
            className={`min-h-[42px] flex-1 sm:flex-none px-3.5 py-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition whitespace-nowrap ${
              activeTab === 'suppliers'
                ? 'bg-[#121A2C] text-[#00D8FF] border border-[#00D8FF]/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            Suppliers ({suppliers.length})
          </button>
        </div>
      </div>

      {activeTab === 'inspector' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Upload & Spec Input */}
          <div className="lg:col-span-5 rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 sm:p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Upload Graphic or Garment Mockup</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Snap a photo on iPhone or pick a PNG/JPG proof. Analyzed statelessly—never stored on cloud servers.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleArtworkFile}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[168px] rounded-xl border border-dashed border-[#2B3B58] bg-[#121A2C]/60 hover:border-[#00D8FF]/60 hover:bg-[#121A2C] transition flex flex-col items-center justify-center p-4 text-center gap-2 overflow-hidden"
            >
              {previewUrl ? (
                <div className="w-full flex flex-col items-center gap-2">
                  <img
                    src={previewUrl}
                    alt="Uploaded artwork preview"
                    className="max-h-48 w-auto rounded-lg object-contain border border-[#1F2A3E]"
                  />
                  <span className="text-xs text-slate-400 truncate max-w-full">{fileName} · Tap to replace</span>
                </div>
              ) : (
                <>
                  <ImagePlus className="h-7 w-7 text-[#00D8FF]" />
                  <span className="text-sm font-medium text-slate-200">Tap to upload artwork or mockup</span>
                  <span className="text-xs text-slate-500">PNG, JPG, WebP · Logos, chest prints, back graphics, embroidery files</span>
                </>
              )}
            </button>

            {previewUrl && (
              <button
                type="button"
                onClick={() => setActiveTab('mockup')}
                className="w-full min-h-[40px] rounded-lg border border-[#00D8FF]/30 bg-[#00D8FF]/10 px-3 py-2 text-xs font-medium text-[#00D8FF] hover:bg-[#00D8FF]/20 flex items-center justify-center gap-1.5 transition"
              >
                <Layers className="h-3.5 w-3.5" />
                Preview This Artwork on Garment Mockup
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-400">Target Garment</span>
                <select
                  value={garmentType}
                  onChange={(e) => setGarmentType(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 text-xs text-slate-100 focus:border-[#00D8FF] focus:outline-none"
                >
                  {GARMENT_PRESETS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-400">Print / Decoration Method</span>
                <select
                  value={printMethod}
                  onChange={(e) => setPrintMethod(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 text-xs text-slate-100 focus:border-[#00D8FF] focus:outline-none"
                >
                  {PRINT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-400">Garment Colorway</span>
                <input
                  type="text"
                  value={fabricColor}
                  onChange={(e) => setFabricColor(e.target.value)}
                  placeholder="e.g. Washed Black, Vintage Cream"
                  className="w-full min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-[#00D8FF] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-400">Client WhatsApp (Optional)</span>
                <input
                  type="tel"
                  value={clientWhatsApp}
                  onChange={(e) => setClientWhatsApp(e.target.value)}
                  placeholder="+44 7700 900123"
                  className="w-full min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-[#00D8FF] focus:outline-none"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-400">Production Notes (Optional)</span>
              <textarea
                rows={2}
                value={designerNotes}
                onChange={(e) => setDesignerNotes(e.target.value)}
                placeholder="e.g. Client wants oversized back print with subtle puff ink on main typography..."
                className="w-full rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-[#00D8FF] focus:outline-none"
              />
            </label>

            {inspectError && (
              <p className="text-xs text-rose-400 flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {inspectError}
              </p>
            )}

            <button
              type="button"
              onClick={handleRunInspection}
              disabled={isInspecting || !imageBase64}
              className="w-full min-h-[46px] rounded-lg bg-[#00D8FF] text-[#05080F] font-semibold text-xs px-4 py-2.5 flex items-center justify-center gap-2 hover:bg-[#38E2FF] disabled:opacity-40 transition"
            >
              {isInspecting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {isInspecting ? 'Inspecting Print Readiness...' : 'Inspect Artwork & Build Tech Pack'}
            </button>
          </div>

          {/* Inspection Output & Tech-Pack */}
          <div className="lg:col-span-7 rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 sm:p-5 flex flex-col justify-between">
            {!critique ? (
              <div className="h-full min-h-[300px] flex flex-col items-center justify-center text-center px-6 py-10">
                <Shirt className="h-10 w-10 text-slate-600 mb-3" />
                <h3 className="text-sm font-medium text-slate-200">No artwork inspected yet</h3>
                <p className="text-xs text-slate-400 max-w-md mt-1">
                  Upload any logo, graphic, or mockup to get an instant color-separation estimate, best print method
                  (screen, puff, DTF, embroidery), production risk flags, and a printable Factory Tech-Pack PDF.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Score & Key Spec Row */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2A3E] pb-4">
                  <div>
                    <div className="text-xs uppercase tracking-wider text-slate-400">Print Readiness Verdict</div>
                    <div className={`text-base font-semibold mt-0.5 ${verdictMeta?.color}`}>
                      {verdictMeta?.label}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-400">Score</div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-[#00D8FF]">
                      {critique.printReadinessScore}
                      <span className="text-xs font-normal text-slate-500">/100</span>
                    </div>
                  </div>
                </div>

                {/* Spec Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-lg border border-[#1F2A3E] bg-[#121A2C] p-3">
                    <div className="text-[11px] uppercase tracking-wider text-slate-400">Best Method</div>
                    <div className="text-xs font-semibold text-slate-100 mt-1">{critique.recommendedMethod}</div>
                  </div>
                  <div className="rounded-lg border border-[#1F2A3E] bg-[#121A2C] p-3">
                    <div className="text-[11px] uppercase tracking-wider text-slate-400">Color Separations</div>
                    <div className="text-xs font-semibold text-slate-100 mt-1 font-mono tabular-nums">
                      {critique.estimatedColorCount} {critique.estimatedColorCount === 1 ? 'screen / color' : 'screens / colors'}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{critique.colorPaletteSummary}</div>
                  </div>
                  <div className="rounded-lg border border-[#1F2A3E] bg-[#121A2C] p-3">
                    <div className="text-[11px] uppercase tracking-wider text-slate-400">Fabric &amp; Placement</div>
                    <div className="text-xs font-semibold text-slate-100 mt-1">{critique.recommendedFabricGsm}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{critique.placementGuidance}</div>
                  </div>
                </div>

                {/* Risks & Improvements */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-[#1F2A3E] bg-[#121A2C]/60 p-3 space-y-1.5">
                    <div className="text-xs font-semibold text-[#FFB800] flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Production Risk Flags
                    </div>
                    {critique.risks.length === 0 ? (
                      <p className="text-xs text-slate-400">No major print risks detected.</p>
                    ) : (
                      <ul className="space-y-1 text-xs text-slate-300">
                        {critique.risks.map((r, i) => (
                          <li key={i} className="leading-relaxed">
                            • {r}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-lg border border-[#1F2A3E] bg-[#121A2C]/60 p-3 space-y-1.5">
                    <div className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Pre-Press Adjustments
                    </div>
                    {critique.improvements.length === 0 ? (
                      <p className="text-xs text-slate-400">Artwork is clean as supplied.</p>
                    ) : (
                      <ul className="space-y-1 text-xs text-slate-300">
                        {critique.improvements.map((imp, i) => (
                          <li key={i} className="leading-relaxed">
                            • {imp}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Tech-Pack Summary */}
                <div className="rounded-lg border border-[#1F2A3E] bg-[#121A2C] p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 text-[#00D8FF]" />
                      Tech-Pack Spec Summary
                    </span>
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(critique.techPackSummary)}
                      className="text-[11px] text-slate-400 hover:text-[#00D8FF] flex items-center gap-1"
                    >
                      <ClipboardCopy className="h-3 w-3" />
                      Copy
                    </button>
                  </div>
                  <p className="text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {critique.techPackSummary}
                  </p>
                </div>

                {savedNotice && <p className="text-xs text-emerald-400">{savedNotice}</p>}

                {/* Action Buttons */}
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowTechPackPdf(true)}
                    className="min-h-[44px] rounded-lg bg-[#00D8FF] text-[#05080F] hover:bg-[#38E2FF] px-3.5 py-2 text-xs font-semibold flex items-center gap-1.5 transition"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print / PDF Tech-Pack
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveTechPack}
                    className="min-h-[44px] rounded-lg border border-[#00D8FF]/40 bg-[#00D8FF]/10 text-[#00D8FF] hover:bg-[#00D8FF]/20 px-3.5 py-2 text-xs font-medium flex items-center gap-1.5 transition"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Save to Vault
                  </button>

                  <a
                    href={buildWhatsAppLink(clientWhatsApp, critique.clientApprovalMessage)}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[44px] rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 px-3.5 py-2 text-xs font-medium flex items-center gap-1.5 transition"
                  >
                    <Send className="h-3.5 w-3.5" />
                    Send Proof on WhatsApp
                  </a>

                  <button
                    type="button"
                    onClick={() =>
                      onSpeakText(
                        `Print inspection complete, ${state.settings.honorific || 'sir'}. Readiness score is ${critique.printReadinessScore} out of 100. I recommend ${critique.recommendedMethod} with approximately ${critique.estimatedColorCount} color separations on ${critique.recommendedFabricGsm}. ${critique.risks[0] ? `One note to watch: ${critique.risks[0]}` : 'No critical production risks found.'}`
                      )
                    }
                    className="min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] text-slate-200 hover:border-[#00D8FF]/50 px-3.5 py-2 text-xs font-medium flex items-center gap-1.5 transition"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-[#00D8FF]" />
                    Read Verdict
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'mockup' && (
        <GarmentMockupComposer
          initialArtworkUrl={previewUrl}
          initialArtworkName={fileName}
          businessName={state.settings.businessName}
          defaultClientPhone={clientWhatsApp}
          onLogSignal={onLogSignal}
        />
      )}

      {activeTab === 'costing' && (
        /* Apparel Costing & Margin Calculator */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">Batch Production Costing</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Factor in blanks or cut-and-sew, print/embroidery, trims, screen setup fees, and target gross margin.
                </p>
              </div>
            </div>

            {/* Quick Autofill Row from Supplier Price Book & Phone Book */}
            {(suppliers.length > 0 || state.contacts.length > 0) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg border border-[#1F2A3E] bg-[#121A2C]/60 p-3">
                {suppliers.length > 0 && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#00D8FF]">Load Blank from Price Book</span>
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const found = suppliers.find((s) => s.id === e.target.value);
                        if (found) applySupplierToCosting(found);
                      }}
                      className="w-full min-h-[38px] rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-2.5 py-1.5 text-xs text-slate-200 focus:border-[#00D8FF] focus:outline-none"
                    >
                      <option value="">Choose saved blank supplier...</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.supplierName} — {s.garmentName} ({formatCurrency(s.unitCost, s.currency || currency)})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {state.contacts.length > 0 && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-400">Pick Client from Phone Book</span>
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const c = state.contacts.find((ct) => ct.id === e.target.value);
                        if (c) {
                          setQuoteClientName(c.name);
                          setQuoteClientPhone(c.whatsappPhone || '');
                        }
                      }}
                      className="w-full min-h-[38px] rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-2.5 py-1.5 text-xs text-slate-200 focus:border-[#00D8FF] focus:outline-none"
                    >
                      <option value="">Autofill client name &amp; WhatsApp...</option>
                      {state.contacts
                        .filter((c) => c.stage !== 'blocked')
                        .slice(0, 150)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} {c.company ? `(${c.company})` : ''}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="sm:col-span-3 block space-y-1">
                <span className="text-xs font-medium text-slate-400">Garment / Project Description</span>
                <input
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  className="w-full min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 text-xs text-slate-100 focus:border-[#00D8FF] focus:outline-none"
                />
              </label>

              <label className="sm:col-span-2 block space-y-1">
                <span className="text-xs font-medium text-slate-400">Client Name (Optional)</span>
                <input
                  type="text"
                  value={quoteClientName}
                  onChange={(e) => setQuoteClientName(e.target.value)}
                  placeholder="e.g. Apex Streetwear"
                  className="w-full min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-[#00D8FF] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-400">Client WhatsApp</span>
                <input
                  type="tel"
                  value={quoteClientPhone}
                  onChange={(e) => setQuoteClientPhone(e.target.value)}
                  placeholder="+44 7700..."
                  className="w-full min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-[#00D8FF] focus:outline-none"
                />
              </label>
            </div>

            {/* MOQ Quantity selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">Order Quantity (MOQ Units)</span>
                <input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                  className="w-24 rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-2.5 py-1.5 text-right font-mono tabular-nums text-xs text-slate-100 focus:border-[#00D8FF] focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {MOQ_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setQuantity(preset)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-mono tabular-nums border transition ${
                      quantity === preset
                        ? 'border-[#00D8FF] bg-[#00D8FF]/15 text-[#00D8FF]'
                        : 'border-[#1F2A3E] bg-[#121A2C] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {preset} pcs
                  </button>
                ))}
              </div>
            </div>

            {/* Unit Cost Inputs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Blank / Cut-Sew ({currency})</span>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  value={blankCost}
                  onChange={(e) => setBlankCost(Number(e.target.value) || 0)}
                  className="w-full min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 font-mono tabular-nums text-xs text-slate-100 focus:border-[#00D8FF] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Print / Emb. ({currency})</span>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  value={printCost}
                  onChange={(e) => setPrintCost(Number(e.target.value) || 0)}
                  className="w-full min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 font-mono tabular-nums text-xs text-slate-100 focus:border-[#00D8FF] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Labels / Pack ({currency})</span>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  value={trimPackCost}
                  onChange={(e) => setTrimPackCost(Number(e.target.value) || 0)}
                  className="w-full min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 font-mono tabular-nums text-xs text-slate-100 focus:border-[#00D8FF] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Setup / Screens ({currency})</span>
                <input
                  type="number"
                  step="5"
                  min={0}
                  value={setupFee}
                  onChange={(e) => setSetupFee(Number(e.target.value) || 0)}
                  className="w-full min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 font-mono tabular-nums text-xs text-slate-100 focus:border-[#00D8FF] focus:outline-none"
                />
              </label>
            </div>

            {/* Target Gross Margin Slider */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400 font-medium">Target Gross Profit Margin</span>
                <span className="font-mono tabular-nums font-semibold text-[#00D8FF]">{costing.clampedMargin}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={80}
                step={1}
                value={costing.clampedMargin}
                onChange={(e) => setTargetMarginPct(Number(e.target.value))}
                className="w-full accent-[#00D8FF]"
              />
            </div>
          </div>

          {/* Live Quote & Profit Summary */}
          <div className="lg:col-span-5 rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 sm:p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-4">
              <h2 className="text-sm font-semibold text-slate-100">Quote &amp; Margin Breakdown</h2>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-[#1F2A3E] bg-[#121A2C] p-3">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">Landed Cost / Unit</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-slate-100 mt-1">
                    {formatCurrency(costing.landedUnitCost, currency)}
                  </div>
                </div>

                <div className="rounded-lg border border-[#00D8FF]/30 bg-[#00D8FF]/5 p-3">
                  <div className="text-[11px] uppercase tracking-wider text-[#00D8FF]">Quote Price / Unit</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-[#00D8FF] mt-1">
                    {formatCurrency(costing.recommendedUnitPrice, currency)}
                  </div>
                </div>
              </div>

              <label className="flex items-center justify-between rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3.5 py-2.5 text-xs text-slate-200 cursor-pointer">
                <span>Include South African VAT ({vatRate}%)</span>
                <input
                  type="checkbox"
                  checked={includeVat}
                  onChange={(e) => setIncludeVat(e.target.checked)}
                  className="h-4 w-4 accent-[#00D8FF]"
                />
              </label>

              <div className="rounded-lg border border-[#1F2A3E] bg-[#121A2C] p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Total Production Cost ({costing.qty} pcs)</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {formatCurrency(costing.totalProductionCost, currency)}
                  </span>
                </div>
                {includeVat && (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">Subtotal (Excl. VAT)</span>
                      <span className="font-mono tabular-nums text-slate-200">
                        {formatCurrency(costing.totalQuoteExclVat, currency)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">SA VAT ({vatRate}%)</span>
                      <span className="font-mono tabular-nums text-slate-200">
                        {formatCurrency(costing.vatAmount, currency)}
                      </span>
                    </div>
                  </>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">
                    Total Client Quote{includeVat ? ' (Incl. VAT)' : ''}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-100">
                    {formatCurrency(costing.totalQuote, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">50% Production Deposit</span>
                  <span className="font-mono tabular-nums text-[#FFB800]">
                    {formatCurrency(costing.deposit50, currency)}
                  </span>
                </div>
                <div className="border-t border-[#1F2A3E] pt-2.5 flex items-center justify-between">
                  <span className="font-semibold text-emerald-400">Projected Net Profit</span>
                  <span className="font-mono tabular-nums text-base font-bold text-emerald-400">
                    {formatCurrency(costing.netProfit, currency)}
                  </span>
                </div>
              </div>

              {costingFeedback && <p className="text-xs text-emerald-400">{costingFeedback}</p>}
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowQuoteApproval(true)}
                className="w-full min-h-[46px] rounded-lg bg-[#00D8FF] text-[#05080F] font-semibold text-xs px-4 py-2.5 flex items-center justify-center gap-2 hover:bg-[#38E2FF] transition"
              >
                <Printer className="h-4 w-4" />
                Client Quote &amp; Approval Sheet (PDF / WhatsApp)
              </button>

              <a
                href={buildWhatsAppLink(quoteClientPhone, quoteWhatsAppText)}
                target="_blank"
                rel="noreferrer"
                className="w-full min-h-[42px] rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 font-semibold text-xs px-4 py-2 flex items-center justify-center gap-2 hover:bg-emerald-500/20 transition"
              >
                <Send className="h-4 w-4" />
                Quick-Send Quote on WhatsApp
              </a>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCreateInvoice}
                  className="min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] hover:border-[#00D8FF]/50 text-slate-100 text-xs font-medium px-3 py-2 flex items-center justify-center gap-1.5 transition"
                >
                  <Receipt className="h-3.5 w-3.5 text-[#FFB800]" />
                  Convert to Invoice
                </button>
                <button
                  type="button"
                  onClick={handleSaveCostingToVault}
                  className="min-h-[44px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] hover:border-[#00D8FF]/50 text-slate-100 text-xs font-medium px-3 py-2 flex items-center justify-center gap-1.5 transition"
                >
                  <FileText className="h-3.5 w-3.5 text-[#00D8FF]" />
                  Save to Vault
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'suppliers' && (
        /* Blank Garment & Cut-and-Sew Supplier Price Book */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 sm:p-5 space-y-3.5">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">Add Blank / Cut-and-Sew Supplier</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Keep wholesale blank prices, GSM specs, MOQs, and supplier contacts ready for 1-tap costing and reordering.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Supplier / Mill Name</span>
                <input
                  type="text"
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  placeholder="e.g. Stanley/Stella, Portugal Mill"
                  className="w-full min-h-[42px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#00D8FF]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Garment / Blank Style</span>
                <input
                  type="text"
                  value={supGarment}
                  onChange={(e) => setSupGarment(e.target.value)}
                  placeholder="e.g. Boxy Heavyweight Hoodie"
                  className="w-full min-h-[42px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#00D8FF]"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Fabric / GSM</span>
                <input
                  type="text"
                  value={supGsm}
                  onChange={(e) => setSupGsm(e.target.value)}
                  placeholder="e.g. 460gsm 100% Cotton"
                  className="w-full min-h-[42px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#00D8FF]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Supplier Phone / WhatsApp</span>
                <input
                  type="tel"
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  placeholder="+44 7700 900123"
                  className="w-full min-h-[42px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#00D8FF]"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Unit Cost ({currency})</span>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  value={supUnitCost}
                  onChange={(e) => setSupUnitCost(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 font-mono tabular-nums text-xs text-slate-100 outline-none focus:border-[#00D8FF]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">MOQ (pcs)</span>
                <input
                  type="number"
                  min={1}
                  value={supMoq}
                  onChange={(e) => setSupMoq(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 font-mono tabular-nums text-xs text-slate-100 outline-none focus:border-[#00D8FF]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Lead (Days)</span>
                <input
                  type="number"
                  min={1}
                  value={supLeadDays}
                  onChange={(e) => setSupLeadDays(e.target.value)}
                  className="w-full min-h-[42px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 font-mono tabular-nums text-xs text-slate-100 outline-none focus:border-[#00D8FF]"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-xs text-slate-400">Notes (Dye lots, sizing fit, freight)</span>
              <input
                type="text"
                value={supNotes}
                onChange={(e) => setSupNotes(e.target.value)}
                placeholder="e.g. Pre-shrunk boxy fit, 5-day courier from Porto"
                className="w-full min-h-[42px] rounded-lg border border-[#1F2A3E] bg-[#121A2C] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#00D8FF]"
              />
            </label>

            <button
              type="button"
              onClick={handleAddSupplier}
              disabled={!supName.trim() || !supGarment.trim()}
              className="w-full min-h-[44px] rounded-lg bg-[#00D8FF] px-4 py-2 text-xs font-semibold text-[#05080F] hover:bg-[#38E2FF] disabled:opacity-40 flex items-center justify-center gap-2 transition"
            >
              <Plus className="h-4 w-4" />
              Save to Supplier Price Book
            </button>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-100">Saved Blanks &amp; Factory Suppliers</h2>
              <span className="font-mono text-xs text-slate-400">{suppliers.length} saved</span>
            </div>

            {suppliers.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#24324B] px-6 py-12 text-center">
                <Building2 className="mx-auto h-8 w-8 text-slate-600" />
                <p className="mt-2 text-sm font-medium text-slate-200">No blank suppliers saved yet</p>
                <p className="mt-1 text-xs text-slate-400 max-w-md mx-auto">
                  Add your wholesale blank vendors, screen printers, or cut-and-sew mills on the left to plug their unit costs directly into batch quotes and reorder in 1 tap.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {suppliers.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl border border-[#1F2A3E] bg-[#121A2C] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-white">
                          {s.garmentName}{' '}
                          <span className="font-normal text-slate-400">· {s.supplierName}</span>
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          {s.fabricGsm && <span className="text-cyan-300">{s.fabricGsm}</span>}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">MOQ {s.moq} pcs</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{s.leadTimeDays}d lead time</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-base font-bold tabular-nums text-[#00D8FF]">
                          {formatCurrency(s.unitCost, s.currency || currency)}
                          <span className="text-[11px] font-normal text-slate-400">/pc</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onDeleteSupplier(s.id)}
                          className="rounded p-1.5 text-slate-500 hover:text-rose-400"
                          title="Delete supplier"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {s.notes && <p className="text-xs text-slate-400">{s.notes}</p>}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => applySupplierToCosting(s)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#00D8FF]/40 bg-[#00D8FF]/10 px-3 py-1.5 text-xs font-medium text-[#00D8FF] hover:bg-[#00D8FF]/20"
                      >
                        <Calculator className="h-3.5 w-3.5" />
                        Use in Costing
                      </button>
                      {s.whatsappPhone && (
                        <>
                          <a
                            href={buildTelLink(s.whatsappPhone)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/40"
                          >
                            <PhoneCall className="h-3.5 w-3.5 text-cyan-400" />
                            Call
                          </a>
                          <a
                            href={buildWhatsAppLink(
                              s.whatsappPhone,
                              `Hi ${s.supplierName}, checking current stock & lead time on ${s.garmentName} (${s.fabricGsm || 'standard spec'}) for an upcoming batch of ${s.moq}+ pcs.`
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                          >
                            <Send className="h-3.5 w-3.5" />
                            WhatsApp Supplier
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Printable Factory Tech-Pack Spec Sheet Modal */}
      {critique && (
        <TechPackPrintModal
          isOpen={showTechPackPdf}
          onClose={() => setShowTechPackPdf(false)}
          businessName={state.settings.businessName}
          ownerName={state.settings.ownerName}
          artworkPreviewUrl={previewUrl}
          artworkFileName={fileName}
          garmentType={garmentType}
          fabricColor={fabricColor}
          critique={critique}
        />
      )}

      {/* Branded Client Quote & Mockup Approval Sheet Modal */}
      <ClientQuoteApprovalModal
        isOpen={showQuoteApproval}
        quoteNumber={`QT-${new Date().getFullYear().toString().slice(-2)}${String(state.invoices.length + 1).padStart(3, '0')}`}
        clientName={quoteClientName.trim() || 'Apparel Client'}
        clientPhone={quoteClientPhone.trim()}
        projectName={projectName.trim() || 'Custom Apparel Batch'}
        garmentType={garmentType}
        fabricGsm={critique?.recommendedFabricGsm || '420gsm Heavyweight Cotton'}
        fabricColor={fabricColor || 'Custom Colorway'}
        printMethod={critique?.recommendedMethod || printMethod}
        placement={critique?.placementGuidance || 'Front Left Chest + Oversized Back'}
        artworkPreviewUrl={previewUrl}
        quantity={costing.qty}
        sizeBreakdown={autoSizeBreakdown}
        unitPriceExclVat={Number(costing.recommendedUnitPrice.toFixed(2))}
        includeVat={includeVat}
        settings={state.settings}
        onClose={() => setShowQuoteApproval(false)}
      />
    </div>
  );
}
