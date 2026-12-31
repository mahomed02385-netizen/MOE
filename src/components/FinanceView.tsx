import { useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  Mail,
  PhoneCall,
  Plus,
  Printer,
  Receipt,
  ScanLine,
  Trash2,
} from 'lucide-react';
import type {
  AssistantSettings,
  ConfirmActionState,
  CrmContact,
  ExpenseRecord,
  InvoiceRecord,
  OrderItem,
} from '../types';
import {
  buildTelLink,
  buildWhatsAppLink,
  createId,
  formatCurrency,
  formatEftBankingBlock,
  getInvoiceBalanceDue,
  getInvoiceCollectedAmount,
  getNextInvoiceNumber,
} from '../services/localVault';

interface Props {
  invoices: InvoiceRecord[];
  expenses: ExpenseRecord[];
  contacts: CrmContact[];
  settings: AssistantSettings;
  gmailConnected: boolean;
  onAddInvoice: (invoice: InvoiceRecord) => void;
  onUpdateInvoice: (id: string, patch: Partial<InvoiceRecord>) => void;
  onDeleteInvoice: (id: string) => void;
  onAddExpense: (expense: ExpenseRecord) => void;
  onDeleteExpense: (id: string) => void;
  onSendInvoiceEmailConfirmed: (payload: { to: string; subject: string; body: string }) => Promise<void>;
  onRequestConfirm: (action: ConfirmActionState) => void;
  onLogSignal: (eventType: string, summary: string) => void;
}

export function FinanceView({
  invoices,
  expenses,
  contacts,
  settings,
  gmailConnected,
  onAddInvoice,
  onUpdateInvoice,
  onDeleteInvoice,
  onAddExpense,
  onDeleteExpense,
  onSendInvoiceEmailConfirmed,
  onRequestConfirm,
  onLogSignal,
}: Props) {
  const [tab, setTab] = useState<'invoices' | 'expenses'>('invoices');

  // Invoice builder state
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [dueDate, setDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return d.toISOString().slice(0, 10);
  });
  const [items, setItems] = useState<OrderItem[]>([{ name: '', qty: 1, unitPrice: 0 }]);
  const [includeVat, setIncludeVat] = useState<boolean>(() => Boolean(settings.vatEnabled));
  const [invNotes, setInvNotes] = useState('');
  const [printingInvoice, setPrintingInvoice] = useState<InvoiceRecord | null>(null);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);

  // Expense form state
  const [vendor, setVendor] = useState('');
  const [expCategory, setExpCategory] = useState('Supplies');
  const [amount, setAmount] = useState('');
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expNotes, setExpNotes] = useState('');
  const [isScanningReceipt, setIsScanningReceipt] = useState(false);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const receiptInputRef = useRef<HTMLInputElement | null>(null);

  const metrics = useMemo(() => {
    const paid = invoices.reduce((s, i) => s + getInvoiceCollectedAmount(i), 0);
    const pending = invoices.reduce((s, i) => s + getInvoiceBalanceDue(i), 0);
    const spent = expenses.reduce((s, e) => s + e.amount, 0);
    return { paid, pending, spent, net: paid - spent };
  }, [expenses, invoices]);

  const vatRate = settings.vatRate ?? 15;

  const draftSubtotal = useMemo(
    () => items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.unitPrice) || 0), 0),
    [items]
  );

  const draftVatAmount = useMemo(
    () => (includeVat ? Number((draftSubtotal * (vatRate / 100)).toFixed(2)) : 0),
    [draftSubtotal, includeVat, vatRate]
  );

  const draftTotal = useMemo(
    () => Number((draftSubtotal + draftVatAmount).toFixed(2)),
    [draftSubtotal, draftVatAmount]
  );

  const handleCreateInvoice = () => {
    const validItems = items.filter((i) => i.name.trim());
    if (!clientName.trim() || validItems.length === 0) return;
    const invNum = getNextInvoiceNumber(invoices);
    onAddInvoice({
      id: createId('inv'),
      invoiceNumber: invNum,
      clientName: clientName.trim(),
      clientPhone: clientPhone.trim(),
      clientEmail: clientEmail.trim(),
      items: validItems,
      subtotal: draftSubtotal,
      vatRate: includeVat ? vatRate : 0,
      vatAmount: draftVatAmount,
      vatIncluded: includeVat,
      total: draftTotal,
      currency: settings.currency,
      status: 'sent',
      dueDate,
      notes: invNotes.trim(),
      createdAt: new Date().toISOString(),
    });
    onLogSignal('create_invoice', `Created invoice ${invNum} for ${clientName.trim()} (${settings.currency} ${draftTotal})`);
    setClientName('');
    setClientPhone('');
    setClientEmail('');
    setItems([{ name: '', qty: 1, unitPrice: 0 }]);
    setInvNotes('');
  };

  const handleStatusChange = (inv: InvoiceRecord, nextStatus: InvoiceRecord['status']) => {
    if (nextStatus === 'deposit_paid') {
      const half = Number((inv.total * 0.5).toFixed(2));
      onUpdateInvoice(inv.id, {
        status: 'deposit_paid',
        depositAmount: inv.depositAmount && inv.depositAmount > 0 ? inv.depositAmount : half,
        depositPaidAt: inv.depositPaidAt || new Date().toISOString().slice(0, 10),
      });
      onLogSignal('invoice_deposit_paid', `Recorded 50% deposit on ${inv.invoiceNumber} (${inv.clientName})`);
      return;
    }
    onUpdateInvoice(inv.id, { status: nextStatus });
  };

  const handleRequestEmailInvoice = (inv: InvoiceRecord) => {
    setEmailNotice(null);
    const matched = !inv.clientEmail
      ? contacts.find(
          (c) =>
            c.email &&
            (c.name.toLowerCase() === inv.clientName.toLowerCase() ||
              (inv.clientPhone && c.whatsappPhone.replace(/\D/g, '') === inv.clientPhone.replace(/\D/g, '')))
        )
      : undefined;
    const recipient = (inv.clientEmail || matched?.email || '').trim();
    if (!recipient) {
      setEmailNotice(`Add an email address to ${inv.invoiceNumber} (or save ${inv.clientName}'s email in Phone Book) to send via Gmail.`);
      return;
    }

    const balanceDue = getInvoiceBalanceDue(inv);
    const depositLine =
      inv.status === 'deposit_paid'
        ? `\n50% Deposit Received: ${formatCurrency(getInvoiceCollectedAmount(inv), inv.currency)}\nRemaining Balance Due: ${formatCurrency(balanceDue, inv.currency)}`
        : '';
    const vatLine =
      inv.vatIncluded && inv.vatAmount
        ? `\nSubtotal (Excl. VAT): ${formatCurrency(inv.subtotal ?? inv.total - inv.vatAmount, inv.currency)}\nVAT (${inv.vatRate ?? 15}%): ${formatCurrency(inv.vatAmount, inv.currency)}`
        : '';
    const eftBlock = formatEftBankingBlock(settings, inv.invoiceNumber);

    const subject = `${inv.vatIncluded ? 'Tax Invoice' : 'Invoice'} ${inv.invoiceNumber} from ${settings.businessName || settings.ownerName || 'Our Studio'} — ${formatCurrency(balanceDue > 0 ? balanceDue : inv.total, inv.currency)}`;
    const body = [
      `Hello ${inv.clientName},`,
      '',
      `Please find your ${inv.vatIncluded ? 'tax invoice' : 'invoice'} details below:`,
      `Invoice Number: ${inv.invoiceNumber}`,
      settings.vatNumber && inv.vatIncluded ? `VAT Reg No: ${settings.vatNumber}` : '',
      `Due Date: ${inv.dueDate}`,
      '',
      ...inv.items.map(
        (i) => `• ${i.qty}× ${i.name} — ${formatCurrency(i.qty * i.unitPrice, inv.currency)}`
      ),
      vatLine,
      `\nInvoice Total${inv.vatIncluded ? ' (Incl. VAT)' : ''}: ${formatCurrency(inv.total, inv.currency)}${depositLine}`,
      eftBlock ? `\n${eftBlock}` : '',
      inv.notes ? `\nNotes: ${inv.notes}` : '',
      '',
      `Kind regards,`,
      settings.ownerName || settings.businessName || 'Accounts',
    ]
      .filter(Boolean)
      .join('\n');

    onRequestConfirm({
      title: `Send Invoice ${inv.invoiceNumber} via Gmail`,
      description: 'Review the invoice email below before MOE sends it from your connected Gmail account.',
      confirmLabel: 'Send Invoice Email',
      details: [
        { label: 'To', value: recipient },
        { label: 'Subject', value: subject },
        { label: 'Amount', value: formatCurrency(balanceDue > 0 ? balanceDue : inv.total, inv.currency) },
        { label: 'Message Preview', value: body },
      ],
      onConfirm: async () => {
        await onSendInvoiceEmailConfirmed({ to: recipient, subject, body });
        if (!inv.clientEmail) {
          onUpdateInvoice(inv.id, { clientEmail: recipient });
        }
        setEmailNotice(`Invoice ${inv.invoiceNumber} sent via Gmail to ${recipient}.`);
        onLogSignal('invoice_emailed', `Sent invoice ${inv.invoiceNumber} to ${recipient}`);
      },
    });
  };

  const handleCreateExpense = () => {
    const num = parseFloat(amount);
    if (!vendor.trim() || Number.isNaN(num) || num <= 0) return;
    onAddExpense({
      id: createId('exp'),
      vendor: vendor.trim(),
      category: expCategory,
      amount: num,
      currency: settings.currency,
      date: expDate,
      notes: expNotes.trim(),
      createdAt: new Date().toISOString(),
    });
    onLogSignal('log_expense', `Logged ${expCategory} expense to ${vendor.trim()} (${settings.currency} ${num})`);
    setVendor('');
    setAmount('');
    setExpNotes('');
  };

  const handleReceiptScan = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsScanningReceipt(true);
    setScanNotice(null);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = String(reader.result || '');
        const base64 = result.split(',')[1];
        const res = await fetch('/api/scan/document', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: base64,
            mimeType: file.type || 'image/png',
            hint: 'receipt',
            currency: settings.currency,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Receipt scan failed.');
        if (data.expense?.vendor || data.expense?.amount) {
          onAddExpense({
            id: createId('exp'),
            vendor: data.expense.vendor || 'Scanned Vendor',
            category: data.expense.category || 'Supplies',
            amount: Number(data.expense.amount) || 0,
            currency: settings.currency,
            date: data.expense.date || new Date().toISOString().slice(0, 10),
            notes: data.expense.notes || data.summary || '',
            scannedFromReceipt: true,
            createdAt: new Date().toISOString(),
          });
          setScanNotice(`Receipt scanned & logged: ${data.expense.vendor || 'Expense'} (${formatCurrency(Number(data.expense.amount) || 0, settings.currency)}).`);
        } else {
          setScanNotice(data.summary || 'Scanned document, but no receipt total was detected.');
        }
      } catch (err) {
        setScanNotice(err instanceof Error ? err.message : 'Unable to scan receipt.');
      } finally {
        setIsScanningReceipt(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Financial KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-4">
          <p className="text-xs text-slate-400">Collected Revenue</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-400">
            {formatCurrency(metrics.paid, settings.currency)}
          </p>
        </div>
        <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-4">
          <p className="text-xs text-slate-400">Outstanding Balance</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-amber-400">
            {formatCurrency(metrics.pending, settings.currency)}
          </p>
        </div>
        <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-4">
          <p className="text-xs text-slate-400">Total Expenses</p>
          <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-200">
            {formatCurrency(metrics.spent, settings.currency)}
          </p>
        </div>
        <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-4">
          <p className="text-xs text-slate-400">Net Cash Position</p>
          <p className={`mt-1 font-mono text-xl font-semibold tabular-nums ${metrics.net >= 0 ? 'text-cyan-400' : 'text-red-400'}`}>
            {formatCurrency(metrics.net, settings.currency)}
          </p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-1 rounded-lg border border-[#1F2A3E] bg-[#111827] p-1 w-fit">
        <button
          type="button"
          onClick={() => setTab('invoices')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
            tab === 'invoices' ? 'bg-[#1B273D] text-cyan-300' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Invoices ({invoices.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('expenses')}
          className={`rounded-md px-3.5 py-1.5 text-xs font-semibold ${
            tab === 'expenses' ? 'bg-[#1B273D] text-cyan-300' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          Expenses &amp; Receipts ({expenses.length})
        </button>
      </div>

      {tab === 'invoices' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-5 space-y-3">
            <h2 className="font-display text-lg font-semibold text-white">Quick Invoice Builder</h2>

            {contacts.length > 0 && (
              <select
                defaultValue=""
                onChange={(e) => {
                  const found = contacts.find((c) => c.id === e.target.value);
                  if (found) {
                    setClientName(found.name);
                    setClientPhone(found.whatsappPhone || '');
                    setClientEmail(found.email || '');
                  }
                }}
                className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-300 outline-none focus:border-cyan-500"
              >
                <option value="">Autofill client from Phone Book...</option>
                {contacts
                  .filter((c) => c.stage !== 'blocked')
                  .slice(0, 150)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.company ? `(${c.company})` : ''}
                    </option>
                  ))}
              </select>
            )}

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Client name"
                className="rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
              />
              <input
                type="tel"
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="Client WhatsApp (optional)"
                className="rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
              />
            </div>

            <input
              type="email"
              value={clientEmail}
              onChange={(e) => setClientEmail(e.target.value)}
              placeholder="Client email (for sending via Gmail)"
              className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
            />

            <div className="space-y-2">
              <p className="text-xs text-slate-400">Line Items</p>
              {items.map((row, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={row.name}
                    onChange={(e) =>
                      setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it)))
                    }
                    placeholder="Item or service"
                    className="col-span-6 rounded-lg border border-[#24324B] bg-[#0B111E] px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-cyan-500"
                  />
                  <input
                    type="number"
                    min={1}
                    value={row.qty}
                    onChange={(e) =>
                      setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, qty: Number(e.target.value) || 1 } : it)))
                    }
                    placeholder="Qty"
                    className="col-span-2 rounded-lg border border-[#24324B] bg-[#0B111E] px-2 py-1.5 font-mono text-xs text-slate-100 outline-none"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={row.unitPrice}
                    onChange={(e) =>
                      setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, unitPrice: Number(e.target.value) || 0 } : it)))
                    }
                    placeholder="Price"
                    className="col-span-3 rounded-lg border border-[#24324B] bg-[#0B111E] px-2 py-1.5 font-mono text-xs text-slate-100 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))}
                    className="col-span-1 flex items-center justify-center text-slate-500 hover:text-red-400"
                    aria-label="Remove item"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setItems((prev) => [...prev, { name: '', qty: 1, unitPrice: 0 }])}
                className="text-xs font-medium text-cyan-400 hover:text-cyan-300"
              >
                + Add line item
              </button>
            </div>

            <label className="flex items-center justify-between rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-200 cursor-pointer">
              <span>Include South African VAT ({vatRate}%)</span>
              <input
                type="checkbox"
                checked={includeVat}
                onChange={(e) => setIncludeVat(e.target.checked)}
                className="h-4 w-4 accent-cyan-500"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-400">Due Date</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-2.5 py-1.5 font-mono text-xs text-slate-200 outline-none"
                />
              </div>
              <div className="flex flex-col justify-end text-right">
                {includeVat && (
                  <span className="font-mono text-[10px] tabular-nums text-slate-400">
                    Sub {formatCurrency(draftSubtotal, settings.currency)} + VAT {formatCurrency(draftVatAmount, settings.currency)}
                  </span>
                )}
                <span className="text-[11px] text-slate-400">
                  {includeVat ? `Total (Incl. ${vatRate}% VAT)` : 'Invoice Total'}
                </span>
                <span className="font-mono text-lg font-semibold tabular-nums text-white">
                  {formatCurrency(draftTotal, settings.currency)}
                </span>
              </div>
            </div>

            <input
              type="text"
              value={invNotes}
              onChange={(e) => setInvNotes(e.target.value)}
              placeholder="Payment terms / 50% deposit / bank details (optional)"
              className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
            />

            <button
              type="button"
              onClick={handleCreateInvoice}
              disabled={!clientName.trim() || items.every((i) => !i.name.trim())}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Create Invoice ({getNextInvoiceNumber(invoices)})
            </button>
          </section>

          <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-7 space-y-3">
            <h2 className="font-display text-lg font-semibold text-white">Invoices</h2>

            {emailNotice && (
              <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-200">
                {emailNotice}
              </div>
            )}

            {invoices.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#24324B] py-12 text-center">
                <Receipt className="mx-auto h-7 w-7 text-slate-600" />
                <p className="mt-2 text-sm text-slate-300">No invoices yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Create one here or convert any detected WhatsApp Order or Apparel Quote directly into an invoice.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {invoices.map((inv) => {
                  const collected = getInvoiceCollectedAmount(inv);
                  const balanceDue = getInvoiceBalanceDue(inv);
                  const eftText = formatEftBankingBlock(settings, inv.invoiceNumber);
                  const waBase =
                    inv.status === 'deposit_paid'
                      ? `Hello ${inv.clientName}, thank you for your 50% deposit (${formatCurrency(collected, inv.currency)}) on invoice ${inv.invoiceNumber}. Remaining balance due before dispatch: ${formatCurrency(balanceDue, inv.currency)}.`
                      : `Hello ${inv.clientName}, here is ${inv.vatIncluded ? 'tax invoice' : 'invoice'} ${inv.invoiceNumber} from ${settings.businessName || 'us'} for ${formatCurrency(inv.total, inv.currency)}${inv.vatIncluded ? ` (incl. ${inv.vatRate ?? 15}% VAT)` : ''} (due ${inv.dueDate}). Items: ${inv.items.map((i) => `${i.qty}x ${i.name}`).join(', ')}.`;
                  const waText = eftText ? `${waBase}\n\n${eftText}` : waBase;

                  return (
                    <div
                      key={inv.id}
                      className="rounded-lg border border-[#1F2A3E] bg-[#0B111E] p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-white">
                            <span className="font-mono text-cyan-400">{inv.invoiceNumber}</span> · {inv.clientName}
                          </p>
                          <p className="text-xs text-slate-400">
                            Due <span className="font-mono tabular-nums">{inv.dueDate}</span> · {inv.items.length} item(s)
                            {inv.clientEmail ? ` · ${inv.clientEmail}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <div className="text-right">
                            <span className="font-mono text-base font-semibold tabular-nums text-white block">
                              {formatCurrency(inv.total, inv.currency)}
                            </span>
                            {inv.status === 'deposit_paid' && (
                              <span className="font-mono text-[11px] tabular-nums text-amber-300">
                                Paid {formatCurrency(collected, inv.currency)} · Due {formatCurrency(balanceDue, inv.currency)}
                              </span>
                            )}
                          </div>
                          <select
                            value={inv.status}
                            onChange={(e) =>
                              handleStatusChange(inv, e.target.value as InvoiceRecord['status'])
                            }
                            aria-label="Invoice status"
                            className="rounded-lg border border-[#24324B] bg-[#111827] px-2 py-1 text-xs text-slate-200 outline-none"
                          >
                            <option value="draft">Draft</option>
                            <option value="sent">Sent</option>
                            <option value="deposit_paid">50% Deposit Paid</option>
                            <option value="paid">Paid in Full</option>
                            <option value="overdue">Overdue</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => onDeleteInvoice(inv.id)}
                            className="rounded p-1 text-slate-500 hover:text-red-400"
                            title="Delete invoice"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {inv.clientPhone && (
                          <a
                            href={buildTelLink(inv.clientPhone)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20"
                          >
                            <PhoneCall className="h-3 w-3" />
                            Call
                          </a>
                        )}
                        <a
                          href={buildWhatsAppLink(inv.clientPhone, waText)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                        >
                          Send via WhatsApp
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        {gmailConnected && (
                          <button
                            type="button"
                            onClick={() => handleRequestEmailInvoice(inv)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-3 py-1.5 text-xs font-medium text-indigo-300 hover:bg-indigo-500/20"
                          >
                            <Mail className="h-3 w-3" />
                            Send via Gmail
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPrintingInvoice(inv)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/40"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Print / PDF
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-white">Log Business Expense</h2>
              <input
                ref={receiptInputRef}
                type="file"
                accept="image/*,application/pdf"
                onChange={handleReceiptScan}
                className="hidden"
              />
              <button
                type="button"
                disabled={isScanningReceipt}
                onClick={() => receiptInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/20 whitespace-nowrap"
              >
                <ScanLine className="h-3.5 w-3.5" />
                {isScanningReceipt ? 'Scanning...' : 'Scan Receipt'}
              </button>
            </div>

            {scanNotice && (
              <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-xs text-cyan-200">
                {scanNotice}
              </div>
            )}

            <input
              type="text"
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              placeholder="Vendor / Supplier"
              className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value)}
                className="rounded-lg border border-[#24324B] bg-[#0B111E] px-2.5 py-2 text-xs text-slate-200 outline-none"
              >
                <option value="Supplies">Supplies &amp; Blanks</option>
                <option value="Delivery">Shipping &amp; Couriers</option>
                <option value="Software">Software &amp; Tools</option>
                <option value="Travel">Travel &amp; Fuel</option>
                <option value="Utilities">Studio &amp; Utilities</option>
                <option value="Other">Other</option>
              </select>
              <input
                type="number"
                step="0.01"
                min={0}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={`Amount (${settings.currency})`}
                className="rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-cyan-500"
              />
            </div>
            <input
              type="date"
              value={expDate}
              onChange={(e) => setExpDate(e.target.value)}
              className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 font-mono text-xs text-slate-200 outline-none"
            />
            <input
              type="text"
              value={expNotes}
              onChange={(e) => setExpNotes(e.target.value)}
              placeholder="Expense note (optional)"
              className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
            />
            <button
              type="button"
              onClick={handleCreateExpense}
              disabled={!vendor.trim() || !amount}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Save Expense
            </button>
          </section>

          <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-7 space-y-3">
            <h2 className="font-display text-lg font-semibold text-white">Recorded Expenses</h2>
            {expenses.length === 0 ? (
              <p className="py-12 text-center text-xs text-slate-400">
                No expenses logged yet. Log one manually or click Scan Receipt to extract a photo or PDF receipt automatically.
              </p>
            ) : (
              <div className="divide-y divide-[#1F2A3E] rounded-lg border border-[#1F2A3E] bg-[#0B111E]">
                {expenses.map((exp) => (
                  <div key={exp.id} className="flex items-center justify-between gap-4 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium text-white">{exp.vendor}</p>
                      <p className="text-xs text-slate-400">
                        {exp.category} · <span className="font-mono tabular-nums">{exp.date}</span>
                        {exp.scannedFromReceipt ? ' · Scanned from receipt' : ''}
                      </p>
                      {exp.notes && <p className="mt-0.5 text-xs text-slate-500">{exp.notes}</p>}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-semibold tabular-nums text-slate-200">
                        {formatCurrency(exp.amount, exp.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteExpense(exp.id)}
                        className="rounded p-1 text-slate-500 hover:text-red-400"
                        title="Delete expense"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Printable Invoice Preview Modal */}
      {printingInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPrintingInvoice(null)}
        >
          <div
            className="w-full max-w-2xl rounded-xl bg-white p-8 text-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-slate-200 pb-6">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
                  {printingInvoice.vatIncluded ? 'TAX INVOICE' : 'INVOICE'}
                </p>
                <h3 className="font-display text-2xl font-bold text-slate-900">
                  {settings.businessName || 'Invoice'}
                </h3>
                <p className="mt-1 text-xs text-slate-500">{settings.ownerName}</p>
                {settings.vatNumber && printingInvoice.vatIncluded && (
                  <p className="mt-0.5 font-mono text-[11px] text-slate-600">
                    VAT Reg No: {settings.vatNumber}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="font-mono text-lg font-bold text-slate-900">{printingInvoice.invoiceNumber}</p>
                <p className="text-xs text-slate-500">Due: {printingInvoice.dueDate}</p>
                <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                  Status: {printingInvoice.status.replace(/_/g, ' ')}
                </p>
              </div>
            </div>

            <div className="mt-6">
              <p className="text-xs font-semibold text-slate-500">Bill To</p>
              <p className="mt-1 text-base font-semibold text-slate-900">{printingInvoice.clientName}</p>
              {printingInvoice.clientPhone && (
                <p className="font-mono text-xs text-slate-600">{printingInvoice.clientPhone}</p>
              )}
              {printingInvoice.clientEmail && (
                <p className="text-xs text-slate-600">{printingInvoice.clientEmail}</p>
              )}
            </div>

            <table className="mt-6 w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2">Description</th>
                  <th className="py-2 text-right">Qty</th>
                  <th className="py-2 text-right">Unit Price</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {printingInvoice.items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 text-slate-800">{it.name}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{it.qty}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">
                      {formatCurrency(it.unitPrice, printingInvoice.currency)}
                    </td>
                    <td className="py-2.5 text-right font-mono font-medium tabular-nums">
                      {formatCurrency(it.qty * it.unitPrice, printingInvoice.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-6 flex justify-end border-t border-slate-200 pt-4">
              <div className="text-right space-y-1">
                {printingInvoice.vatIncluded && (
                  <>
                    <p className="text-xs text-slate-500">
                      Subtotal (Excl. VAT):{' '}
                      <span className="font-mono font-medium text-slate-800">
                        {formatCurrency(
                          printingInvoice.subtotal ??
                            printingInvoice.total - (printingInvoice.vatAmount || 0),
                          printingInvoice.currency
                        )}
                      </span>
                    </p>
                    <p className="text-xs text-slate-500">
                      VAT ({printingInvoice.vatRate ?? 15}%):{' '}
                      <span className="font-mono font-medium text-slate-800">
                        {formatCurrency(printingInvoice.vatAmount || 0, printingInvoice.currency)}
                      </span>
                    </p>
                  </>
                )}
                {printingInvoice.status === 'deposit_paid' ? (
                  <>
                    <p className="text-xs text-slate-500">
                      Invoice Total{printingInvoice.vatIncluded ? ' (Incl. VAT)' : ''}:{' '}
                      <span className="font-mono font-semibold text-slate-800">
                        {formatCurrency(printingInvoice.total, printingInvoice.currency)}
                      </span>
                    </p>
                    <p className="text-xs text-emerald-700">
                      50% Deposit Paid{printingInvoice.depositPaidAt ? ` (${printingInvoice.depositPaidAt})` : ''}:{' '}
                      <span className="font-mono font-semibold">
                        −{formatCurrency(getInvoiceCollectedAmount(printingInvoice), printingInvoice.currency)}
                      </span>
                    </p>
                    <p className="pt-1 text-xs text-slate-500">Remaining Balance Due</p>
                    <p className="font-mono text-2xl font-bold tabular-nums text-slate-900">
                      {formatCurrency(getInvoiceBalanceDue(printingInvoice), printingInvoice.currency)}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-xs text-slate-500">
                      {printingInvoice.status === 'paid'
                        ? 'Paid in Full'
                        : printingInvoice.vatIncluded
                          ? 'Total Due (Incl. VAT)'
                          : 'Total Due'}
                    </p>
                    <p className="font-mono text-2xl font-bold tabular-nums text-slate-900">
                      {formatCurrency(printingInvoice.total, printingInvoice.currency)}
                    </p>
                  </>
                )}
              </div>
            </div>

            {(settings.bankName || settings.bankAccountNumber) && (
              <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
                <p className="font-semibold uppercase tracking-wider text-slate-900 mb-1.5">
                  EFT Banking Details
                </p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                  {settings.bankName && (
                    <p>
                      <span className="text-slate-500">Bank:</span> {settings.bankName}
                    </p>
                  )}
                  {settings.bankAccountHolder && (
                    <p>
                      <span className="text-slate-500">Account Holder:</span> {settings.bankAccountHolder}
                    </p>
                  )}
                  {settings.bankAccountNumber && (
                    <p className="font-mono">
                      <span className="font-sans text-slate-500">Account No:</span> {settings.bankAccountNumber}
                    </p>
                  )}
                  {settings.bankBranchCode && (
                    <p className="font-mono">
                      <span className="font-sans text-slate-500">Branch Code:</span> {settings.bankBranchCode}
                    </p>
                  )}
                  {settings.bankAccountType && (
                    <p>
                      <span className="text-slate-500">Type:</span> {settings.bankAccountType}
                    </p>
                  )}
                  <p className="font-mono">
                    <span className="font-sans text-slate-500">Reference:</span> {printingInvoice.invoiceNumber}
                  </p>
                </div>
              </div>
            )}

            {printingInvoice.notes && (
              <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-600">
                Notes: {printingInvoice.notes}
              </p>
            )}

            <div className="no-print mt-8 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPrintingInvoice(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
