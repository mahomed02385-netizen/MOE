import { MessageSquare, Printer, X } from 'lucide-react';
import type { AssistantSettings } from '../types';
import { buildWhatsAppLink, formatCurrency, formatEftBankingBlock } from '../services/localVault';

interface ClientQuoteApprovalModalProps {
  isOpen: boolean;
  quoteNumber: string;
  clientName: string;
  clientPhone: string;
  projectName: string;
  garmentType: string;
  fabricGsm: string;
  fabricColor: string;
  printMethod: string;
  placement: string;
  artworkPreviewUrl?: string | null;
  quantity: number;
  sizeBreakdown: Record<string, number>;
  unitPriceExclVat: number;
  includeVat: boolean;
  settings: AssistantSettings;
  onClose: () => void;
}

const SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'] as const;

export function ClientQuoteApprovalModal({
  isOpen,
  quoteNumber,
  clientName,
  clientPhone,
  projectName,
  garmentType,
  fabricGsm,
  fabricColor,
  printMethod,
  placement,
  artworkPreviewUrl,
  quantity,
  sizeBreakdown,
  unitPriceExclVat,
  includeVat,
  settings,
  onClose,
}: ClientQuoteApprovalModalProps) {
  if (!isOpen) return null;

  const currency = settings.currency || 'ZAR';
  const vatRate = settings.vatRate || 15;
  const subtotal = unitPriceExclVat * quantity;
  const vatAmount = includeVat ? subtotal * (vatRate / 100) : 0;
  const grandTotal = subtotal + vatAmount;
  const deposit50 = grandTotal * 0.5;
  const issueDate = new Date().toISOString().slice(0, 10);
  const validUntil = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

  const sizeSummary = SIZES.filter((s) => (sizeBreakdown[s] || 0) > 0)
    .map((s) => `${s}: ${sizeBreakdown[s]}`)
    .join(' | ');

  const eftBlock = formatEftBankingBlock(settings, quoteNumber);

  const whatsappSummary = [
    `*${settings.businessName || 'Design & Apparel Studio'} — Client Quote & Artwork Approval*`,
    `Quote Ref: ${quoteNumber} | Date: ${issueDate}`,
    `Client: ${clientName || 'Valued Client'}`,
    `Project: ${projectName}`,
    `Specs: ${garmentType} · ${fabricGsm} · ${fabricColor} · ${printMethod} (${placement})`,
    sizeSummary ? `Size Run (${quantity} units): ${sizeSummary}` : `Quantity: ${quantity} units`,
    `Unit Price (excl. VAT): ${formatCurrency(unitPriceExclVat, currency)}`,
    includeVat ? `Subtotal: ${formatCurrency(subtotal, currency)} + ${vatRate}% VAT: ${formatCurrency(vatAmount, currency)}` : '',
    `*Total Quote: ${formatCurrency(grandTotal, currency)}*`,
    `*50% Production Deposit to commence: ${formatCurrency(deposit50, currency)}*`,
    eftBlock,
    `Reply *APPROVED* once artwork & sizing are confirmed.`,
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm">
      <div className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#24324B] bg-white text-slate-900 shadow-2xl">
        {/* Toolbar (hidden on print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
          <div className="font-display text-sm font-semibold">
            Client Quote &amp; Mockup Approval Sheet — {quoteNumber}
          </div>
          <div className="flex items-center gap-2">
            <a
              href={buildWhatsAppLink(clientPhone, whatsappSummary)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Send via WhatsApp
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
              aria-label="Close approval sheet"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Printable Document */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6">
          {/* Brand Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-slate-950">
                {settings.businessName || settings.ownerName || 'Design & Apparel Studio'}
              </h1>
              <p className="text-xs text-slate-600 mt-0.5">
                Official Production Quotation &amp; Client Artwork Sign-Off
              </p>
              {includeVat && settings.vatNumber && (
                <p className="mt-1 font-mono text-[11px] text-slate-700">VAT Reg No: {settings.vatNumber}</p>
              )}
            </div>
            <div className="text-right text-xs">
              <div className="font-mono text-base font-bold text-slate-950">{quoteNumber}</div>
              <div className="text-slate-600">Date: {issueDate}</div>
              <div className="text-slate-600">Valid Until: {validUntil}</div>
            </div>
          </div>

          {/* Client & Project Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1">
              <div className="font-semibold uppercase tracking-wider text-[10px] text-slate-500">Prepared For</div>
              <div className="text-sm font-bold text-slate-950">{clientName || 'Client Name'}</div>
              {clientPhone && <div className="font-mono text-slate-700">{clientPhone}</div>}
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1">
              <div className="font-semibold uppercase tracking-wider text-[10px] text-slate-500">Garment Specifications</div>
              <div className="font-semibold text-slate-950">{projectName}</div>
              <div className="text-slate-700">
                {garmentType} · {fabricGsm} · {fabricColor}
              </div>
              <div className="text-slate-600">
                Decoration: {printMethod} ({placement})
              </div>
            </div>
          </div>

          {/* Artwork / Mockup Visual Proof */}
          {artworkPreviewUrl && (
            <div className="rounded-xl border border-slate-200 p-4">
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Artwork &amp; Placement Proof
              </div>
              <div className="flex items-center justify-center rounded-lg bg-slate-100 p-4">
                <img
                  src={artworkPreviewUrl}
                  alt="Garment artwork proof"
                  className="max-h-56 w-auto object-contain"
                />
              </div>
            </div>
          )}

          {/* Size Breakdown Table */}
          <div>
            <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Size Ratio Breakdown (XS–3XL)
            </div>
            <div className="grid grid-cols-8 overflow-hidden rounded-lg border border-slate-300 text-center text-xs">
              {SIZES.map((sz) => (
                <div key={sz} className="border-r border-slate-200">
                  <div className="bg-slate-100 py-1 font-semibold text-slate-700">{sz}</div>
                  <div className="py-1.5 font-mono font-semibold text-slate-900">{sizeBreakdown[sz] || 0}</div>
                </div>
              ))}
              <div>
                <div className="bg-slate-900 py-1 font-semibold text-white">TOTAL</div>
                <div className="py-1.5 font-mono font-bold text-slate-950">{quantity}</div>
              </div>
            </div>
          </div>

          {/* ZAR Pricing Summary */}
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold">Description</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Qty</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Unit Price</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Line Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    {projectName} ({garmentType}, {fabricGsm}, {printMethod})
                  </td>
                  <td className="px-4 py-3 text-right font-mono">{quantity}</td>
                  <td className="px-4 py-3 text-right font-mono">{formatCurrency(unitPriceExclVat, currency)}</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold">
                    {formatCurrency(subtotal, currency)}
                  </td>
                </tr>
              </tbody>
            </table>

            <div className="border-t border-slate-200 bg-slate-50 px-4 py-3 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal (Excl. VAT)</span>
                <span className="font-mono">{formatCurrency(subtotal, currency)}</span>
              </div>
              {includeVat && (
                <div className="flex justify-between text-slate-600">
                  <span>South African VAT ({vatRate}%)</span>
                  <span className="font-mono">{formatCurrency(vatAmount, currency)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-300 pt-1.5 text-sm font-bold text-slate-950">
                <span>Total Quotation ({currency})</span>
                <span className="font-mono">{formatCurrency(grandTotal, currency)}</span>
              </div>
              <div className="flex justify-between text-xs font-semibold text-cyan-800">
                <span>50% Production Deposit Required to Commence</span>
                <span className="font-mono">{formatCurrency(deposit50, currency)}</span>
              </div>
            </div>
          </div>

          {/* EFT Banking Details + Sign-Off */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-1">
              <div className="font-semibold uppercase tracking-wider text-[10px] text-slate-500">
                EFT Banking Details
              </div>
              {settings.bankName || settings.bankAccountNumber ? (
                <>
                  {settings.bankName && <div>Bank: <strong>{settings.bankName}</strong></div>}
                  {settings.bankAccountHolder && <div>Account Holder: <strong>{settings.bankAccountHolder}</strong></div>}
                  {settings.bankAccountNumber && (
                    <div className="font-mono">Account No: <strong>{settings.bankAccountNumber}</strong></div>
                  )}
                  {settings.bankBranchCode && (
                    <div className="font-mono">Branch Code: <strong>{settings.bankBranchCode}</strong></div>
                  )}
                  {settings.bankAccountType && <div>Account Type: {settings.bankAccountType}</div>}
                  <div>Payment Reference: <strong className="font-mono">{quoteNumber}</strong></div>
                </>
              ) : (
                <p className="text-slate-500">
                  Add your EFT banking details in Settings → South African VAT &amp; EFT Banking to print them here automatically.
                </p>
              )}
            </div>

            <div className="rounded-xl border border-slate-300 p-4 text-xs space-y-3">
              <div className="font-semibold uppercase tracking-wider text-[10px] text-slate-500">
                Client Artwork &amp; Production Approval
              </div>
              <p className="text-[11px] text-slate-600">
                I confirm the spelling, placement, sizing, garment colorway, and quoted ZAR total above are approved for bulk production.
              </p>
              <div className="grid grid-cols-2 gap-3 pt-4">
                <div className="border-t border-slate-400 pt-1 text-[10px] text-slate-500">Client Signature</div>
                <div className="border-t border-slate-400 pt-1 text-[10px] text-slate-500">Date</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
