import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  Kanban,
  List,
  Mail,
  PhoneCall,
  Receipt,
  Search,
  Shirt,
  ShoppingBag,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  ApparelSpecs,
  AssistantSettings,
  CrmContact,
  GmailMessageSummary,
  OrderStatus,
  ProductionStage,
  WhatsAppOrder,
} from '../types';
import { buildTelLink, buildWhatsAppLink, createId, formatCurrency } from '../services/localVault';

interface Props {
  orders: WhatsAppOrder[];
  settings: AssistantSettings;
  habitsText: string;
  gmailConnected: boolean;
  gmailMessages: GmailMessageSummary[];
  importedGmailIds: string[];
  webhookConnected: boolean;
  onOrderDetected: (order: WhatsAppOrder, spokenAnnouncement?: string) => void;
  onUpdateOrder: (id: string, patch: Partial<WhatsAppOrder>) => void;
  onDeleteOrder: (id: string) => void;
  onSaveCustomerToCrm: (contact: Omit<CrmContact, 'id' | 'createdAt'>) => void;
  onCreateInvoiceFromOrder: (order: WhatsAppOrder) => void;
  onMarkGmailImported: (ids: string[]) => void;
  onLogSignal: (eventType: string, summary: string) => void;
}

const STATUS_LABELS: Record<OrderStatus, { label: string; color: string }> = {
  new: { label: 'New Order', color: 'text-amber-400' },
  confirmed: { label: 'Confirmed', color: 'text-cyan-400' },
  invoiced: { label: 'Invoiced', color: 'text-indigo-300' },
  fulfilled: { label: 'Fulfilled', color: 'text-emerald-400' },
};

const PRODUCTION_STAGES: Array<{
  value: ProductionStage;
  label: string;
  shortLabel: string;
  accent: string;
  customerMessage: (order: WhatsAppOrder) => string;
}> = [
  {
    value: 'artwork_pending',
    label: 'Artwork Pending',
    shortLabel: 'Artwork',
    accent: 'text-slate-300',
    customerMessage: (o) =>
      `Hi ${o.customerName}, quick update on your order — we are currently preparing your artwork & print proof and will send it across shortly for approval.`,
  },
  {
    value: 'mockup_approved',
    label: 'Mockup Approved',
    shortLabel: 'Mockup OK',
    accent: 'text-cyan-300',
    customerMessage: (o) =>
      `Hi ${o.customerName}, thanks for approving the mockup! Your specs are locked in and moving into sampling/production setup.`,
  },
  {
    value: 'sampling',
    label: 'Sampling',
    shortLabel: 'Sampling',
    accent: 'text-amber-300',
    customerMessage: (o) =>
      `Hi ${o.customerName}, your garment sample is now being produced. We will share photos as soon as it comes off the press.`,
  },
  {
    value: 'in_production',
    label: 'In Production',
    shortLabel: 'In Prod',
    accent: 'text-indigo-300',
    customerMessage: (o) =>
      `Hi ${o.customerName}, great news — your full batch is now in production! We will notify you as soon as it enters final quality control.`,
  },
  {
    value: 'qc',
    label: 'Quality Control',
    shortLabel: 'QC',
    accent: 'text-fuchsia-300',
    customerMessage: (o) =>
      `Hi ${o.customerName}, your order has finished production and is currently in final Quality Control & packing ahead of dispatch.`,
  },
  {
    value: 'dispatched',
    label: 'Dispatched',
    shortLabel: 'Dispatched',
    accent: 'text-emerald-400',
    customerMessage: (o) =>
      `Hi ${o.customerName}, your order has been dispatched! Let us know once it arrives safely.`,
  },
];

function getOrderUnits(order: WhatsAppOrder): number {
  if (order.apparelSpecs?.totalUnits && order.apparelSpecs.totalUnits > 0) {
    return order.apparelSpecs.totalUnits;
  }
  return order.items.reduce((sum, i) => sum + (Number(i.qty) || 0), 0);
}

export function WhatsAppOrdersView({
  orders,
  settings,
  habitsText,
  gmailConnected,
  gmailMessages,
  importedGmailIds,
  webhookConnected,
  onOrderDetected,
  onUpdateOrder,
  onDeleteOrder,
  onSaveCustomerToCrm,
  onCreateInvoiceFromOrder,
  onMarkGmailImported,
  onLogSignal,
}: Props) {
  const [viewMode, setViewMode] = useState<'feed' | 'board'>('feed');
  const [rawText, setRawText] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isScanningGmail, setIsScanningGmail] = useState(false);
  const [resultNote, setResultNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const webhookUrl = `${window.location.origin}/api/whatsapp/webhook`;
  const todayIso = new Date().toISOString().slice(0, 10);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.customerName.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q) ||
        o.items.some((i) => i.name.toLowerCase().includes(q)) ||
        o.deliveryNotes.toLowerCase().includes(q)
      );
    });
  }, [orders, searchQuery, statusFilter]);

  const totalOrderValue = useMemo(
    () => orders.reduce((sum, o) => sum + (Number(o.estimatedTotal) || 0), 0),
    [orders]
  );

  const analyzeInput = async (payload: {
    text?: string;
    imageBase64?: string;
    imageMimeType?: string;
    source: WhatsAppOrder['source'];
    senderHint?: string;
    silent?: boolean;
  }): Promise<boolean> => {
    if (!payload.silent) {
      setError(null);
      setResultNote(null);
    }
    setIsAnalyzing(true);
    try {
      const res = await fetch('/api/orders/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: payload.text,
          imageBase64: payload.imageBase64,
          imageMimeType: payload.imageMimeType,
          currency: settings.currency,
          businessName: settings.businessName,
          habitsText,
          senderHint: payload.senderHint,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Order analysis failed.');

      if (!data.isOrder) {
        if (!payload.silent) {
          setResultNote(
            `Not classified as a customer order: ${data.summary || 'General conversation or inquiry.'}`
          );
        }
        return false;
      }

      const items = Array.isArray(data.items) && data.items.length > 0
        ? data.items.map((it: any) => ({
            name: String(it.name || 'Item'),
            qty: Number(it.qty) || 1,
            unitPrice: Number(it.unitPrice) || 0,
          }))
        : [{ name: 'Requested items', qty: 1, unitPrice: Number(data.estimatedTotal) || 0 }];

      const computedTotal =
        Number(data.estimatedTotal) ||
        items.reduce((acc: number, it: { qty: number; unitPrice: number }) => acc + it.qty * it.unitPrice, 0);

      const rawSpecs = data.apparelSpecs;
      let apparelSpecs: ApparelSpecs | undefined;
      if (rawSpecs && typeof rawSpecs === 'object') {
        const sizeMap: Record<string, number> = {};
        let totalUnits = 0;
        if (Array.isArray(rawSpecs.sizeBreakdown)) {
          for (const entry of rawSpecs.sizeBreakdown) {
            const sz = String(entry?.size || '').trim().toUpperCase();
            const q = Number(entry?.qty) || 0;
            if (sz && q > 0) {
              sizeMap[sz] = (sizeMap[sz] || 0) + q;
              totalUnits += q;
            }
          }
        }
        const hasAnySpec =
          Boolean(rawSpecs.garmentType) ||
          Boolean(rawSpecs.fabricGsm) ||
          Boolean(rawSpecs.colorway) ||
          Boolean(rawSpecs.printMethod) ||
          Boolean(rawSpecs.targetDispatchDate) ||
          Object.keys(sizeMap).length > 0;
        if (hasAnySpec) {
          apparelSpecs = {
            garmentType: rawSpecs.garmentType || undefined,
            fabricGsm: rawSpecs.fabricGsm || undefined,
            colorway: rawSpecs.colorway || undefined,
            printMethod: rawSpecs.printMethod || undefined,
            targetDispatchDate: rawSpecs.targetDispatchDate || undefined,
            sizeBreakdown: Object.keys(sizeMap).length > 0 ? sizeMap : undefined,
            totalUnits: totalUnits > 0 ? totalUnits : undefined,
            productionStage: 'artwork_pending',
          };
        }
      }

      const newOrder: WhatsAppOrder = {
        id: createId('ord'),
        source: payload.source,
        customerName: data.customerName || 'WhatsApp Customer',
        phone: data.phone || senderPhone.trim(),
        items,
        estimatedTotal: computedTotal,
        currency: data.currency || settings.currency,
        deliveryNotes: data.deliveryNotes || '',
        urgency: data.urgency === 'urgent' || data.urgency === 'low' ? data.urgency : 'normal',
        status: 'new',
        rawMessage: payload.text || data.summary || 'Extracted from WhatsApp screenshot',
        suggestedCustomerReply: data.suggestedCustomerReply,
        suggestedOwnerAlert: data.suggestedOwnerAlert,
        apparelSpecs,
        alertAcknowledged: false,
        createdAt: new Date().toISOString(),
      };

      onOrderDetected(newOrder, payload.silent ? undefined : data.spokenAnnouncement);
      onLogSignal('whatsapp_order', `Logged order from ${newOrder.customerName} (${newOrder.currency} ${newOrder.estimatedTotal})`);
      if (!payload.silent) {
        setRawText('');
        setSenderPhone('');
        setResultNote(`Order detected from ${newOrder.customerName} — alert triggered.`);
      }
      return true;
    } catch (err) {
      if (!payload.silent) {
        setError(err instanceof Error ? err.message : 'Unable to analyze message.');
      }
      return false;
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleScreenshotUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.split(',')[1];
      if (base64) {
        analyzeInput({
          imageBase64: base64,
          imageMimeType: file.type || 'image/png',
          source: 'whatsapp_screenshot',
          senderHint: senderPhone.trim() || undefined,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleScanGmailForOrders = async () => {
    if (!gmailConnected || gmailMessages.length === 0) {
      setResultNote('No loaded Gmail messages available to scan yet.');
      return;
    }
    setIsScanningGmail(true);
    setError(null);
    setResultNote(null);
    try {
      const importedSet = new Set(importedGmailIds);
      const orderPattern =
        /order|purchase|invoice|quote|buy|qty|delivery|shipping|hoodie|tee|t-shirt|shirt|print|embroid|garment|batch|moq|sample|mockup/i;
      const allMatches = gmailMessages.filter((m) => orderPattern.test(`${m.subject} ${m.snippet}`));
      const freshMatches = allMatches.filter((m) => !importedSet.has(m.id));
      const skippedCount = allMatches.length - freshMatches.length;

      if (freshMatches.length === 0) {
        setResultNote(
          skippedCount > 0
            ? `All ${skippedCount} matching Gmail thread(s) were already scanned. No new order emails found.`
            : 'Scanned recent Gmail threads — no new order requests matched.'
        );
        return;
      }

      const batch = freshMatches.slice(0, 5);
      const processedIds: string[] = [];
      let importedCount = 0;

      for (const candidate of batch) {
        const added = await analyzeInput({
          text: `From: ${candidate.from}\nSubject: ${candidate.subject}\n\n${candidate.body.slice(0, 1500)}`,
          source: 'gmail_scan',
          senderHint: candidate.from,
          silent: true,
        });
        processedIds.push(candidate.id);
        if (added) importedCount += 1;
      }

      if (processedIds.length > 0) {
        onMarkGmailImported(processedIds);
      }
      setResultNote(
        `Scanned ${batch.length} new Gmail thread(s): imported ${importedCount} order(s)${
          skippedCount > 0 ? ` · skipped ${skippedCount} already scanned` : ''
        }.`
      );
    } finally {
      setIsScanningGmail(false);
    }
  };

  const copyWebhookUrl = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const advanceProductionStage = (order: WhatsAppOrder) => {
    const currentStage = order.apparelSpecs?.productionStage || 'artwork_pending';
    const idx = PRODUCTION_STAGES.findIndex((s) => s.value === currentStage);
    const nextStage = PRODUCTION_STAGES[Math.min(PRODUCTION_STAGES.length - 1, idx + 1)].value;
    onUpdateOrder(order.id, {
      status: nextStage === 'dispatched' ? 'fulfilled' : order.status === 'new' ? 'confirmed' : order.status,
      alertAcknowledged: true,
      apparelSpecs: {
        ...(order.apparelSpecs || {}),
        productionStage: nextStage,
      },
    });
    onLogSignal('production_stage_move', `Moved ${order.customerName} batch to ${nextStage.replace(/_/g, ' ')}`);
  };

  const updateOrderStage = (order: WhatsAppOrder, stage: ProductionStage) => {
    onUpdateOrder(order.id, {
      status: stage === 'dispatched' ? 'fulfilled' : order.status,
      apparelSpecs: {
        ...(order.apparelSpecs || {}),
        productionStage: stage,
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Top KPI Summary & View Switcher */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-4">
            <p className="text-xs text-slate-400">New Unconfirmed Orders</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-amber-400">
              {orders.filter((o) => o.status === 'new').length}
            </p>
          </div>
          <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-4">
            <p className="text-xs text-slate-400">Active Production Units</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-white">
              {orders
                .filter((o) => (o.apparelSpecs?.productionStage || 'artwork_pending') !== 'dispatched')
                .reduce((sum, o) => sum + getOrderUnits(o), 0)}{' '}
              <span className="text-xs font-normal text-slate-400">pcs</span>
            </p>
          </div>
          <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-4">
            <p className="text-xs text-slate-400">Tracked Order Value</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-cyan-400">
              {formatCurrency(totalOrderValue, settings.currency)}
            </p>
          </div>
        </div>

        <div className="flex rounded-lg border border-[#1F2A3E] bg-[#0B111E] p-1 self-start sm:self-center shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('feed')}
            className={`min-h-[40px] rounded-md px-3.5 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 transition whitespace-nowrap ${
              viewMode === 'feed'
                ? 'bg-[#1B273D] text-cyan-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Orders Feed
          </button>
          <button
            type="button"
            onClick={() => setViewMode('board')}
            className={`min-h-[40px] rounded-md px-3.5 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 transition whitespace-nowrap ${
              viewMode === 'board'
                ? 'bg-[#1B273D] text-cyan-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Kanban className="h-3.5 w-3.5" />
            Production Board
          </button>
        </div>
      </div>

      {viewMode === 'board' ? (
        /* Visual 6-Stage Apparel Production Pipeline Board */
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                Apparel Production Pipeline
              </h2>
              <p className="text-xs text-slate-400">
                Track every garment batch from artwork approval through sampling, production, QC, and dispatch—and notify clients on WhatsApp in 1 tap.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
            {PRODUCTION_STAGES.map((stage, stageIndex) => {
              const stageOrders = orders.filter(
                (o) => (o.apparelSpecs?.productionStage || 'artwork_pending') === stage.value
              );
              const stageUnits = stageOrders.reduce((sum, o) => sum + getOrderUnits(o), 0);
              const nextStage = PRODUCTION_STAGES[stageIndex + 1];

              return (
                <div
                  key={stage.value}
                  className="flex flex-col rounded-xl border border-[#1F2A3E] bg-[#111827] p-3.5 min-h-[260px]"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#1F2A3E] pb-2.5">
                    <div>
                      <h3 className={`text-xs font-semibold ${stage.accent}`}>{stage.label}</h3>
                      <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                        {stageOrders.length} job(s) · {stageUnits} pcs
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 space-y-2.5 flex-1">
                    {stageOrders.length === 0 ? (
                      <p className="py-8 text-center text-[11px] text-slate-500">No batches here</p>
                    ) : (
                      stageOrders.map((order) => {
                        const dispatchDate = order.apparelSpecs?.targetDispatchDate;
                        const isOverdue =
                          Boolean(dispatchDate) &&
                          stage.value !== 'dispatched' &&
                          dispatchDate! < todayIso;
                        const units = getOrderUnits(order);
                        const updateUrl = buildWhatsAppLink(
                          order.phone,
                          stage.customerMessage(order)
                        );

                        return (
                          <div
                            key={order.id}
                            className={`rounded-lg border p-3 space-y-2 bg-[#0B111E] ${
                              isOverdue ? 'border-rose-500/50' : 'border-[#1F2A3E]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-white leading-snug">
                                {order.customerName}
                              </p>
                              <span className="font-mono text-[11px] tabular-nums text-cyan-400 shrink-0">
                                {units} pcs
                              </span>
                            </div>

                            <p className="text-[11px] text-slate-300 leading-relaxed">
                              {order.apparelSpecs?.garmentType ||
                                order.items.map((i) => `${i.qty}× ${i.name}`).join(', ')}
                            </p>

                            {(order.apparelSpecs?.colorway || order.apparelSpecs?.printMethod) && (
                              <p className="text-[11px] text-slate-400">
                                {[order.apparelSpecs.colorway, order.apparelSpecs.printMethod]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            )}

                            {dispatchDate && (
                              <p
                                className={`text-[11px] font-mono tabular-nums flex items-center gap-1 ${
                                  isOverdue ? 'text-rose-400 font-semibold' : 'text-slate-400'
                                }`}
                              >
                                {isOverdue && <AlertTriangle className="h-3 w-3 shrink-0" />}
                                Dispatch: {dispatchDate}
                                {isOverdue ? ' (Overdue)' : ''}
                              </p>
                            )}

                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {nextStage && (
                                <button
                                  type="button"
                                  onClick={() => advanceProductionStage(order)}
                                  className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-cyan-500/15 border border-cyan-500/40 px-2 py-1.5 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/25 whitespace-nowrap"
                                >
                                  Move → {nextStage.shortLabel}
                                  <ArrowRight className="h-3 w-3" />
                                </button>
                              )}
                              <a
                                href={updateUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center justify-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-1.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap"
                                title="Send stage update on WhatsApp"
                              >
                                <ExternalLink className="h-3 w-3" />
                                WA Update
                              </a>
                              {order.phone && (
                                <a
                                  href={buildTelLink(order.phone)}
                                  className="inline-flex items-center justify-center rounded-md border border-[#24324B] px-2 py-1.5 text-[11px] text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300"
                                  title={`Call ${order.customerName}`}
                                >
                                  <PhoneCall className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* AI Order Detector & Webhook Box */}
          <section className="space-y-4 lg:col-span-5">
            <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-semibold text-white">
                  Detect WhatsApp Order
                </h2>
                <span className="text-xs text-amber-400">Instant alert trigger</span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Paste a customer WhatsApp message or drop a chat screenshot. If MOE detects an order, it immediately sounds an alert, speaks a British notification, and prepares a one-click WhatsApp alert to your phone.
              </p>

              <div className="mt-4 space-y-3">
                <input
                  type="tel"
                  value={senderPhone}
                  onChange={(e) => setSenderPhone(e.target.value)}
                  placeholder="Customer WhatsApp number (optional)"
                  className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3.5 py-2 font-mono text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
                />
                <textarea
                  rows={4}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder='Example: "Hi, this is Apex Streetwear (+447700900421). Can we order 100x 420gsm washed black hoodies with puff back print — S:20, M:30, L:30, XL:20 for dispatch next Friday?"'
                  className="w-full resize-none rounded-lg border border-[#24324B] bg-[#0B111E] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
                />

                {error && (
                  <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                    {error}
                  </div>
                )}
                {resultNote && (
                  <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-200">
                    {resultNote}
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isAnalyzing || !rawText.trim()}
                    onClick={() =>
                      analyzeInput({
                        text: rawText.trim(),
                        source: 'whatsapp_paste',
                        senderHint: senderPhone.trim() || undefined,
                      })
                    }
                    className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap"
                  >
                    <BellRing className="h-4 w-4" />
                    {isAnalyzing ? 'Checking...' : 'Check & Alert Order'}
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleScreenshotUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#24324B] bg-[#161F30] px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:border-cyan-500/50 hover:text-white whitespace-nowrap"
                  >
                    <ImagePlus className="h-4 w-4 text-cyan-400" />
                    Scan Screenshot
                  </button>
                </div>

                {gmailConnected && (
                  <button
                    type="button"
                    disabled={isScanningGmail || isAnalyzing}
                    onClick={handleScanGmailForOrders}
                    className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#24324B] bg-[#0B111E] px-3.5 py-2 text-xs font-medium text-slate-300 hover:border-cyan-500/50 hover:text-white"
                  >
                    <Mail className="h-3.5 w-3.5 text-cyan-400" />
                    {isScanningGmail
                      ? 'Scanning all new Gmail threads...'
                      : 'Scan All New Gmail Order Emails'}
                  </button>
                )}
              </div>
            </div>

            {/* Optional Meta WhatsApp Business Cloud Webhook Card */}
            <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-white">
                  Live WhatsApp Business Webhook
                </h3>
                <span className={`text-xs ${webhookConnected ? 'text-emerald-400' : 'text-slate-400'}`}>
                  {webhookConnected ? 'Listener ready' : 'Disconnected'}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                Connect a Meta WhatsApp Business Cloud API webhook to receive real-time incoming messages directly in this browser session (zero server disk storage).
              </p>
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3 py-2">
                <code className="flex-1 truncate font-mono text-xs text-slate-300">{webhookUrl}</code>
                <button
                  type="button"
                  onClick={copyWebhookUrl}
                  className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:text-cyan-300 whitespace-nowrap"
                >
                  {copiedWebhook ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedWebhook ? 'Copied' : 'Copy'}
                </button>
              </div>
              {!settings.alertWhatsAppNumber && (
                <p className="mt-2.5 text-xs text-amber-300">
                  Tip: Add your personal WhatsApp Alert Number in Privacy &amp; Settings so one-click order alerts route directly to your phone.
                </p>
              )}
            </div>
          </section>

          {/* Orders Feed */}
          <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2A3E] pb-4">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search orders by customer, item, or phone..."
                  className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] py-2 pl-9 pr-3 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
                />
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-[#0B111E] p-1">
                {(['all', 'new', 'confirmed', 'invoiced', 'fulfilled'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                      statusFilter === s ? 'bg-[#1B273D] text-white' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-4">
              {filteredOrders.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#24324B] px-6 py-12 text-center">
                  <ShoppingBag className="mx-auto h-7 w-7 text-slate-600" />
                  <p className="mt-2 text-sm font-medium text-slate-200">No orders in this view</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Paste a WhatsApp order message or upload a screenshot on the left to test instant order alerts and invoice conversion.
                  </p>
                </div>
              ) : (
                filteredOrders.map((order) => {
                  const statusInfo = STATUS_LABELS[order.status];
                  const ownerAlertMsg =
                    order.suggestedOwnerAlert ||
                    `NEW ORDER ALERT: ${order.customerName} (${order.phone || 'No phone'}) ordered ${order.items.map((i) => `${i.qty}x ${i.name}`).join(', ')}. Est. Total: ${formatCurrency(order.estimatedTotal, order.currency)}. ${order.deliveryNotes}`;
                  const notifyMeUrl = buildWhatsAppLink(settings.alertWhatsAppNumber, ownerAlertMsg);
                  const customerReplyUrl = buildWhatsAppLink(
                    order.phone,
                    order.suggestedCustomerReply ||
                      `Hi ${order.customerName}, thank you for your order! We've logged ${order.items.map((i) => `${i.qty}x ${i.name}`).join(', ')} and will confirm delivery shortly.`
                  );

                  return (
                    <article
                      key={order.id}
                      className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-semibold text-white">{order.customerName}</h3>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                            {order.phone && <span className="font-mono tabular-nums text-slate-300">{order.phone}</span>}
                            {order.phone && <span aria-hidden="true">·</span>}
                            <span className={statusInfo.color}>{statusInfo.label}</span>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">{order.urgency} priority</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="font-mono text-base font-semibold tabular-nums text-white">
                            {formatCurrency(order.estimatedTotal, order.currency)}
                          </span>
                          <select
                            value={order.status}
                            onChange={(e) =>
                              onUpdateOrder(order.id, {
                                status: e.target.value as OrderStatus,
                                alertAcknowledged: true,
                              })
                            }
                            aria-label="Order status"
                            className="rounded-lg border border-[#24324B] bg-[#111827] px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-cyan-500"
                          >
                            <option value="new">New</option>
                            <option value="confirmed">Confirmed</option>
                            <option value="invoiced">Invoiced</option>
                            <option value="fulfilled">Fulfilled</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => onDeleteOrder(order.id)}
                            className="rounded-lg border border-[#24324B] p-1.5 text-slate-400 hover:border-red-500/40 hover:text-red-400"
                            title="Delete order"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Line items */}
                      <div className="divide-y divide-[#1F2A3E] rounded-lg border border-[#1F2A3E] bg-[#111827]">
                        {order.items.map((item, i) => (
                          <div key={i} className="flex items-center justify-between px-3 py-2 text-xs">
                            <span className="text-slate-200">
                              <span className="font-mono tabular-nums text-cyan-400">{item.qty}×</span> {item.name}
                            </span>
                            <span className="font-mono tabular-nums text-slate-400">
                              {item.unitPrice > 0 ? formatCurrency(item.qty * item.unitPrice, order.currency) : 'TBD'}
                            </span>
                          </div>
                        ))}
                      </div>

                      {order.apparelSpecs && (
                        <div className="rounded-lg border border-[#1F2A3E] bg-[#111827] p-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-300">
                              <Shirt className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                              <span className="font-medium text-white">
                                {order.apparelSpecs.garmentType || 'Apparel Production Specs'}
                              </span>
                              {order.apparelSpecs.fabricGsm && (
                                <>
                                  <span className="text-slate-500" aria-hidden="true">·</span>
                                  <span>{order.apparelSpecs.fabricGsm}</span>
                                </>
                              )}
                              {order.apparelSpecs.colorway && (
                                <>
                                  <span className="text-slate-500" aria-hidden="true">·</span>
                                  <span>{order.apparelSpecs.colorway}</span>
                                </>
                              )}
                              {order.apparelSpecs.printMethod && (
                                <>
                                  <span className="text-slate-500" aria-hidden="true">·</span>
                                  <span className="text-cyan-300">{order.apparelSpecs.printMethod}</span>
                                </>
                              )}
                            </div>

                            <select
                              value={order.apparelSpecs.productionStage || 'artwork_pending'}
                              onChange={(e) =>
                                updateOrderStage(order, e.target.value as ProductionStage)
                              }
                              aria-label="Production stage"
                              className="rounded-md border border-[#24324B] bg-[#0B111E] px-2.5 py-1 text-[11px] font-medium text-amber-300 outline-none focus:border-cyan-500"
                            >
                              {PRODUCTION_STAGES.map((st) => (
                                <option key={st.value} value={st.value}>
                                  Stage: {st.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          {order.apparelSpecs.sizeBreakdown && Object.keys(order.apparelSpecs.sizeBreakdown).length > 0 && (
                            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-mono tabular-nums text-slate-300">
                              {Object.entries(order.apparelSpecs.sizeBreakdown).map(([sz, qty]) => (
                                <span key={sz}>
                                  <span className="text-slate-500">{sz}:</span> {qty}
                                </span>
                              ))}
                              {order.apparelSpecs.totalUnits && (
                                <span className="text-cyan-400">Total: {order.apparelSpecs.totalUnits} pcs</span>
                              )}
                              {order.apparelSpecs.targetDispatchDate && (
                                <span className="text-slate-400">Dispatch: {order.apparelSpecs.targetDispatchDate}</span>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {order.deliveryNotes && (
                        <p className="text-xs text-slate-400">Delivery / Notes: {order.deliveryNotes}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {order.phone && (
                          <a
                            href={buildTelLink(order.phone)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 whitespace-nowrap"
                          >
                            <PhoneCall className="h-3.5 w-3.5" />
                            Call Customer
                          </a>
                        )}
                        <a
                          href={notifyMeUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/25 whitespace-nowrap"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Notify Me via WhatsApp
                        </a>
                        <a
                          href={customerReplyUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => onUpdateOrder(order.id, { status: 'confirmed', alertAcknowledged: true })}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Confirm to Customer
                        </a>
                        <button
                          type="button"
                          onClick={() => onCreateInvoiceFromOrder(order)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300 whitespace-nowrap"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          Create Invoice
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onSaveCustomerToCrm({
                              name: order.customerName,
                              company: '',
                              whatsappPhone: order.phone,
                              email: '',
                              stage: 'active',
                              nextFollowUpAt: '',
                              notes: `Ordered: ${order.items.map((i) => `${i.qty}x ${i.name}`).join(', ')}`,
                              lastOrderTotal: order.estimatedTotal,
                            });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300 whitespace-nowrap"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Save to CRM
                        </button>
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
