import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Factory,
  MessageSquare,
  Package,
  Plus,
  Shirt,
  X,
} from 'lucide-react';
import type { AssistantSettings, ProductionStage, WhatsAppOrder } from '../types';
import { buildWhatsAppLink, createId, formatCurrency } from '../services/localVault';

const SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'] as const;

const STAGES: Array<{
  id: ProductionStage;
  label: string;
  shortLabel: string;
  accent: string;
  clientMsg: string;
}> = [
  {
    id: 'artwork_pending',
    label: 'Artwork Pending',
    shortLabel: 'Artwork',
    accent: 'border-slate-500/40 text-slate-300',
    clientMsg: 'is currently in artwork verification — once proof is signed off we will begin sourcing.',
  },
  {
    id: 'mockup_approved',
    label: 'Fabric & Blanks Sourced',
    shortLabel: 'Fabric',
    accent: 'border-sky-500/40 text-sky-300',
    clientMsg: 'has artwork approved and your fabric / blanks are being prepared for the production line.',
  },
  {
    id: 'sampling',
    label: 'Cut & Sew / Sampling',
    shortLabel: 'Cut & Sew',
    accent: 'border-violet-500/40 text-violet-300',
    clientMsg: 'is now in Cut & Sew / pre-production sampling.',
  },
  {
    id: 'in_production',
    label: 'Printing / Embroidery',
    shortLabel: 'Print / Emb',
    accent: 'border-cyan-500/45 text-cyan-300',
    clientMsg: 'is actively on press for printing / embroidery across your full size run.',
  },
  {
    id: 'qc',
    label: 'QC & Packing',
    shortLabel: 'QC Check',
    accent: 'border-amber-500/45 text-amber-300',
    clientMsg: 'has entered final Quality Control inspection and size-ratio packing.',
  },
  {
    id: 'dispatched',
    label: 'Dispatched',
    shortLabel: 'Dispatched',
    accent: 'border-emerald-500/45 text-emerald-300',
    clientMsg: 'has passed QC and been dispatched! Let us know as soon as the cartons arrive.',
  },
];

interface ProductionPipelineViewProps {
  orders: WhatsAppOrder[];
  settings: AssistantSettings;
  onAddOrder: (order: WhatsAppOrder) => void;
  onUpdateOrder: (id: string, patch: Partial<WhatsAppOrder>) => void;
  onLogSignal: (eventType: string, summary: string) => void;
}

export function ProductionPipelineView({
  orders,
  settings,
  onAddOrder,
  onUpdateOrder,
  onLogSignal,
}: ProductionPipelineViewProps) {
  const [stageFilter, setStageFilter] = useState<'all' | ProductionStage>('all');
  const [showNewModal, setShowNewModal] = useState(false);

  // New batch form state
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [garmentType, setGarmentType] = useState('420gsm Boxy Hoodie');
  const [fabricGsm, setFabricGsm] = useState('420gsm French Terry');
  const [colorway, setColorway] = useState('Washed Black');
  const [printMethod, setPrintMethod] = useState('Puff Screen Print + Embroidery');
  const [unitPrice, setUnitPrice] = useState('420');
  const [targetDispatchDate, setTargetDispatchDate] = useState(
    new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10)
  );
  const [sizeCounts, setSizeCounts] = useState<Record<string, number>>({
    XS: 0,
    S: 10,
    M: 25,
    L: 30,
    XL: 20,
    '2XL': 10,
    '3XL': 5,
  });

  const batches = useMemo(() => {
    return orders.map((order) => {
      const stage: ProductionStage =
        order.apparelSpecs?.productionStage ||
        (order.status === 'fulfilled'
          ? 'dispatched'
          : order.status === 'invoiced'
            ? 'in_production'
            : order.status === 'confirmed'
              ? 'mockup_approved'
              : 'artwork_pending');
      const sizes = order.apparelSpecs?.sizeBreakdown || {};
      const sizeSum = Object.values(sizes).reduce((a, b) => a + (Number(b) || 0), 0);
      const itemQty = order.items.reduce((a, i) => a + (Number(i.qty) || 0), 0);
      return {
        order,
        stage,
        sizes,
        totalUnits: sizeSum || order.apparelSpecs?.totalUnits || itemQty || 0,
      };
    });
  }, [orders]);

  const stageCounts = useMemo(() => {
    const map: Record<ProductionStage, number> = {
      artwork_pending: 0,
      mockup_approved: 0,
      sampling: 0,
      in_production: 0,
      qc: 0,
      dispatched: 0,
    };
    for (const b of batches) map[b.stage]++;
    return map;
  }, [batches]);

  const visibleBatches = stageFilter === 'all' ? batches : batches.filter((b) => b.stage === stageFilter);

  const totalActiveUnits = batches
    .filter((b) => b.stage !== 'dispatched')
    .reduce((sum, b) => sum + b.totalUnits, 0);

  const handleMoveStage = (order: WhatsAppOrder, currentStage: ProductionStage, delta: -1 | 1) => {
    const idx = STAGES.findIndex((s) => s.id === currentStage);
    const next = STAGES[idx + delta];
    if (!next) return;
    onUpdateOrder(order.id, {
      status: next.id === 'dispatched' ? 'fulfilled' : order.status === 'new' ? 'confirmed' : order.status,
      apparelSpecs: {
        ...(order.apparelSpecs || {}),
        productionStage: next.id,
      },
    });
    onLogSignal('production_stage_move', `Moved ${order.customerName} batch to ${next.label}`);
  };

  const handleAdjustSize = (order: WhatsAppOrder, sizeKey: string, nextVal: number) => {
    const clean = Math.max(0, Math.floor(nextVal) || 0);
    const prevSizes = { ...(order.apparelSpecs?.sizeBreakdown || {}) };
    prevSizes[sizeKey] = clean;
    const totalUnits = Object.values(prevSizes).reduce((a, b) => a + (Number(b) || 0), 0);
    onUpdateOrder(order.id, {
      apparelSpecs: {
        ...(order.apparelSpecs || {}),
        sizeBreakdown: prevSizes,
        totalUnits,
      },
    });
  };

  const draftTotalUnits = Object.values(sizeCounts).reduce((a, b) => a + (Number(b) || 0), 0);
  const draftTotalValue = draftTotalUnits * (Number(unitPrice) || 0);

  const handleCreateBatch = () => {
    if (!customerName.trim() || draftTotalUnits <= 0) return;
    const cleanPrice = Number(unitPrice) || 0;
    const newOrder: WhatsAppOrder = {
      id: createId('ord'),
      source: 'whatsapp_paste',
      customerName: customerName.trim(),
      phone: phone.trim(),
      items: [
        {
          name: `${garmentType.trim()} (${colorway.trim()})`,
          qty: draftTotalUnits,
          unitPrice: cleanPrice,
        },
      ],
      estimatedTotal: draftTotalUnits * cleanPrice,
      currency: settings.currency || 'ZAR',
      deliveryNotes: `Target dispatch: ${targetDispatchDate}`,
      urgency: 'normal',
      status: 'confirmed',
      rawMessage: `Production batch created: ${draftTotalUnits}x ${garmentType} (${fabricGsm}, ${colorway}, ${printMethod})`,
      apparelSpecs: {
        garmentType: garmentType.trim(),
        fabricGsm: fabricGsm.trim(),
        colorway: colorway.trim(),
        printMethod: printMethod.trim(),
        sizeBreakdown: { ...sizeCounts },
        productionStage: 'artwork_pending',
        targetDispatchDate,
        totalUnits: draftTotalUnits,
      },
      alertAcknowledged: true,
      createdAt: new Date().toISOString(),
    };
    onAddOrder(newOrder);
    onLogSignal('production_batch_created', `Created ${draftTotalUnits}-unit production batch for ${customerName.trim()}`);
    setCustomerName('');
    setPhone('');
    setShowNewModal(false);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-white flex items-center gap-2">
            <Factory className="h-5 w-5 text-cyan-400" />
            Production Floor &amp; Size-Ratio Board
          </h1>
          <p className="mt-0.5 text-xs text-slate-400">
            Track active garment runs from Artwork to Dispatch with XS–3XL size matrices and 1-tap WhatsApp updates.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewModal(true)}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
        >
          <Plus className="h-4 w-4" />
          New Production Batch
        </button>
      </div>

      {/* Stage Pipeline Summary Strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-7">
        <button
          type="button"
          onClick={() => setStageFilter('all')}
          className={`rounded-xl border px-3 py-2.5 text-left transition ${
            stageFilter === 'all'
              ? 'border-cyan-400 bg-cyan-500/15'
              : 'border-[#1F2A3E] bg-[#111827] hover:border-[#2D3C56]'
          }`}
        >
          <div className="text-[11px] text-slate-400">Active Units</div>
          <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-white">{totalActiveUnits}</div>
          <div className="text-[10px] text-cyan-300">{batches.length} total runs</div>
        </button>

        {STAGES.map((st) => (
          <button
            key={st.id}
            type="button"
            onClick={() => setStageFilter((prev) => (prev === st.id ? 'all' : st.id))}
            className={`rounded-xl border px-3 py-2.5 text-left transition ${
              stageFilter === st.id
                ? 'border-cyan-400 bg-cyan-500/15'
                : 'border-[#1F2A3E] bg-[#111827] hover:border-[#2D3C56]'
            }`}
          >
            <div className="truncate text-[11px] text-slate-400">{st.shortLabel}</div>
            <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-white">
              {stageCounts[st.id]}
            </div>
            <div className="truncate text-[10px] text-slate-500">batches</div>
          </button>
        ))}
      </div>

      {/* Active Production Cards */}
      {visibleBatches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#24324B] bg-[#0E1525] p-8 text-center">
          <Shirt className="mx-auto mb-2.5 h-8 w-8 text-cyan-400/60" />
          <p className="text-sm font-medium text-slate-200">No production batches in this stage yet</p>
          <p className="mt-1 text-xs text-slate-400">
            Create a production batch with an XS–3XL size run or log a customer WhatsApp order to track it here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {visibleBatches.map(({ order, stage, sizes, totalUnits }) => {
            const stageIdx = STAGES.findIndex((s) => s.id === stage);
            const stageMeta = STAGES[stageIdx] || STAGES[0];
            const sizeSummary = SIZES.filter((sz) => (sizes[sz] || 0) > 0)
              .map((sz) => `${sz}:${sizes[sz]}`)
              .join(' · ');

            const dispatchDate = order.apparelSpecs?.targetDispatchDate;
            const daysLeft = dispatchDate
              ? Math.ceil((new Date(dispatchDate).getTime() - Date.now()) / 86400000)
              : null;

            const waMessage = [
              `Hi ${order.customerName}, quick production update from ${settings.businessName || 'our studio'}:`,
              `Your order (${totalUnits} units${order.apparelSpecs?.garmentType ? ` — ${order.apparelSpecs.garmentType}` : ''}) ${stageMeta.clientMsg}`,
              sizeSummary ? `Size run: ${sizeSummary}` : '',
              dispatchDate ? `Target dispatch date: ${dispatchDate}` : '',
            ]
              .filter(Boolean)
              .join('\n');

            return (
              <div
                key={order.id}
                className="flex flex-col justify-between rounded-2xl border border-[#1F2A3E] bg-[#111827] p-4 space-y-3.5"
              >
                {/* Card Top */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-sm font-semibold text-white truncate">
                        {order.customerName}
                      </h3>
                      <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${stageMeta.accent}`}>
                        {stageMeta.label}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      {order.apparelSpecs?.garmentType || order.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                      {order.apparelSpecs?.fabricGsm ? ` · ${order.apparelSpecs.fabricGsm}` : ''}
                      {order.apparelSpecs?.colorway ? ` · ${order.apparelSpecs.colorway}` : ''}
                    </p>
                    {order.apparelSpecs?.printMethod && (
                      <p className="text-[11px] text-cyan-300/85 mt-0.5">{order.apparelSpecs.printMethod}</p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-sm font-bold tabular-nums text-white">
                      {formatCurrency(order.estimatedTotal, order.currency || settings.currency)}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                      {totalUnits} units
                    </div>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="grid grid-cols-6 gap-1">
                  {STAGES.map((st, idx) => (
                    <div
                      key={st.id}
                      className={`h-1.5 rounded-full transition-colors ${
                        idx <= stageIdx ? 'bg-cyan-400' : 'bg-[#1F2A3E]'
                      }`}
                      title={st.label}
                    />
                  ))}
                </div>

                {/* Interactive XS–3XL Size Ratio Matrix */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Package className="h-3 w-3 text-cyan-400" />
                      Size Breakdown (XS–3XL)
                    </span>
                    {dispatchDate && (
                      <span
                        className={`inline-flex items-center gap-1 font-mono text-[10px] ${
                          daysLeft !== null && daysLeft < 0
                            ? 'text-red-400'
                            : daysLeft !== null && daysLeft <= 3
                              ? 'text-amber-300'
                              : 'text-slate-400'
                        }`}
                      >
                        <Calendar className="h-3 w-3" />
                        {dispatchDate}
                        {daysLeft !== null &&
                          (daysLeft < 0
                            ? ` (${Math.abs(daysLeft)}d overdue)`
                            : daysLeft === 0
                              ? ' (Due today)'
                              : ` (${daysLeft}d left)`)}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {SIZES.map((sz) => (
                      <label
                        key={sz}
                        className="flex flex-col items-center rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-1 py-1.5"
                      >
                        <span className="text-[10px] font-semibold text-slate-400">{sz}</span>
                        <input
                          type="number"
                          min={0}
                          value={sizes[sz] ?? 0}
                          onChange={(e) => handleAdjustSize(order, sz, Number(e.target.value))}
                          className="mt-0.5 w-full bg-transparent text-center font-mono text-xs font-semibold tabular-nums text-white outline-none focus:text-cyan-300"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1F2A3E] pt-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={stageIdx <= 0}
                      onClick={() => handleMoveStage(order, stage, -1)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#24324B] bg-[#161F30] px-2.5 py-1.5 text-xs text-slate-300 hover:border-cyan-500/50 disabled:opacity-40"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={stageIdx >= STAGES.length - 1}
                      onClick={() => handleMoveStage(order, stage, 1)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-cyan-500/20 border border-cyan-500/40 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/30 disabled:opacity-40"
                    >
                      {stageIdx >= STAGES.length - 1 ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                          Dispatched
                        </>
                      ) : (
                        <>
                          Next: {STAGES[stageIdx + 1]?.shortLabel}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </>
                      )}
                    </button>
                  </div>

                  <a
                    href={buildWhatsAppLink(order.phone, waMessage)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    WhatsApp Update
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create New Production Batch Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-[#24324B] bg-[#0E1525] p-5 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">New Production Batch</h2>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs text-slate-400">Client / Brand Name *</span>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Jozi Streetwear Co"
                  className="mt-1 w-full rounded-lg border border-[#24324B] bg-[#090D16] px-3 py-2 text-xs text-white outline-none focus:border-cyan-500"
                />
              </label>
              <label className="block">
                <span className="text-xs text-slate-400">WhatsApp Number</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+27 82 123 4567"
                  className="mt-1 w-full rounded-lg border border-[#24324B] bg-[#090D16] px-3 py-2 text-xs text-white outline-none focus:border-cyan-500"
                />
              </label>
              <label className="block">
                <span className="text-xs text-slate-400">Garment Style</span>
                <input
                  type="text"
                  value={garmentType}
                  onChange={(e) => setGarmentType(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#24324B] bg-[#090D16] px-3 py-2 text-xs text-white outline-none focus:border-cyan-500"
                />
              </label>
              <label className="block">
                <span className="text-xs text-slate-400">Fabric / GSM</span>
                <input
                  type="text"
                  value={fabricGsm}
                  onChange={(e) => setFabricGsm(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#24324B] bg-[#090D16] px-3 py-2 text-xs text-white outline-none focus:border-cyan-500"
                />
              </label>
              <label className="block">
                <span className="text-xs text-slate-400">Colorway</span>
                <input
                  type="text"
                  value={colorway}
                  onChange={(e) => setColorway(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#24324B] bg-[#090D16] px-3 py-2 text-xs text-white outline-none focus:border-cyan-500"
                />
              </label>
              <label className="block">
                <span className="text-xs text-slate-400">Print / Embroidery</span>
                <input
                  type="text"
                  value={printMethod}
                  onChange={(e) => setPrintMethod(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#24324B] bg-[#090D16] px-3 py-2 text-xs text-white outline-none focus:border-cyan-500"
                />
              </label>
              <label className="block">
                <span className="text-xs text-slate-400">Unit Price ({settings.currency || 'ZAR'})</span>
                <input
                  type="number"
                  min={0}
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#24324B] bg-[#090D16] px-3 py-2 font-mono text-xs text-white outline-none focus:border-cyan-500"
                />
              </label>
              <label className="block">
                <span className="text-xs text-slate-400">Target Dispatch Date</span>
                <input
                  type="date"
                  value={targetDispatchDate}
                  onChange={(e) => setTargetDispatchDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#24324B] bg-[#090D16] px-3 py-2 text-xs text-white outline-none focus:border-cyan-500"
                />
              </label>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs text-slate-300">
                <span>Size Breakdown (XS–3XL)</span>
                <span className="font-mono text-cyan-300">
                  {draftTotalUnits} units · {formatCurrency(draftTotalValue, settings.currency || 'ZAR')}
                </span>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {SIZES.map((sz) => (
                  <label
                    key={sz}
                    className="flex flex-col items-center rounded-lg border border-[#24324B] bg-[#090D16] px-1 py-1.5"
                  >
                    <span className="text-[10px] text-slate-400">{sz}</span>
                    <input
                      type="number"
                      min={0}
                      value={sizeCounts[sz] ?? 0}
                      onChange={(e) =>
                        setSizeCounts((prev) => ({
                          ...prev,
                          [sz]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="mt-0.5 w-full bg-transparent text-center font-mono text-xs font-semibold text-white outline-none"
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded-xl border border-[#24324B] px-4 py-2 text-xs text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateBatch}
                disabled={!customerName.trim() || draftTotalUnits <= 0}
                className="rounded-xl bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
              >
                Add to Production Floor
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
