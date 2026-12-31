import type {
  AssistantSettings,
  BehaviorSignal,
  CrmContact,
  InvoiceRecord,
  IphoneLiveContext,
  LocalWorkspaceState,
  QuickTemplate,
} from '../types';

const STORAGE_KEY = 'jarvis_local_vault_v1';

export const DEFAULT_SETTINGS: AssistantSettings = {
  ownerName: '',
  honorific: 'sir',
  businessName: '',
  alertWhatsAppNumber: '',
  screenerGreeting:
    'Good day. You have reached the office assistant. Might I ask who is calling and the nature of your inquiry so I may brief them immediately?',
  currency: 'ZAR',
  vatEnabled: false,
  vatRate: 15,
  vatNumber: '',
  bankName: '',
  bankAccountHolder: '',
  bankAccountNumber: '',
  bankBranchCode: '',
  bankAccountType: 'Business Cheque',
  bankPaymentReferenceHint: 'Use Invoice Number',
  spokenAlertsEnabled: true,
  soundAlertsEnabled: true,
  browserNotificationsEnabled: false,
  autoLearnHabits: true,
  liveVoiceId: 'Charon',
  speakingRate: 1.0,
  routingProfile: 'balanced',
};

export const DEFAULT_TEMPLATES: QuickTemplate[] = [
  {
    id: 'tpl-order-confirm',
    name: 'Order Confirmed',
    channel: 'whatsapp',
    body: 'Thank you for your order! We have received the details and are preparing it now. We will notify you as soon as it is ready for dispatch.',
  },
  {
    id: 'tpl-unknown-check',
    name: 'Unknown Number Identity Check',
    channel: 'whatsapp',
    body: 'Good day — this is the personal assistant. Might I ask your name and what you are reaching out regarding? If this is a customer order, please share the items and I will prioritize it immediately.',
  },
  {
    id: 'tpl-payment-nudge',
    name: 'Polite Invoice Reminder',
    channel: 'whatsapp',
    body: 'Hello! Just a gentle reminder regarding your open invoice. Please let me know if you need a fresh copy or have any questions.',
  },
  {
    id: 'tpl-artwork-proof',
    name: 'Artwork Proof Ready',
    channel: 'whatsapp',
    body: 'Hi! Your artwork mockup & print placement proof is ready for review. Please check spelling, sizing, and colorway carefully—once you reply APPROVED, we will lock in screens and begin production.',
  },
  {
    id: 'tpl-sample-ready',
    name: 'Pre-Production Sample Ready',
    channel: 'whatsapp',
    body: 'Good news! Your pre-production garment sample is complete and passed our initial stitching and print check. Would you like photos/video right now or shall we arrange collection?',
  },
  {
    id: 'tpl-deposit-50',
    name: '50% Production Deposit',
    channel: 'whatsapp',
    body: 'Thank you for confirming the specs and size breakdown. To lock in your fabric batch and production slot, please settle the 50% production deposit via the attached invoice.',
  },
  {
    id: 'tpl-bulk-dispatched',
    name: 'Bulk Order Dispatched',
    channel: 'whatsapp',
    body: 'Your bulk apparel order has cleared final QC, been packed by size ratio, and is now dispatched! Tracking details are below—let us know as soon as the cartons land.',
  },
  {
    id: 'tpl-followup-email',
    name: 'Client Follow-Up Email',
    channel: 'email',
    body: 'Hope your week is going well. Following up on our recent garment specs and artwork discussion to see if you are ready to proceed with sampling or bulk production.',
  },
];

export function createEmptyWorkspaceState(): LocalWorkspaceState {
  return {
    orders: [],
    screened: [],
    reminders: [],
    contacts: [],
    suppliers: [],
    notes: [],
    templates: DEFAULT_TEMPLATES,
    habits: [],
    signals: [],
    proactiveSuggestions: [],
    invoices: [],
    expenses: [],
    meetings: [],
    importedGmailIds: [],
    chatHistory: [],
    iphoneEvents: [],
    memories: [],
    automations: [],
    auditLog: [],
    settings: DEFAULT_SETTINGS,
  };
}

export function loadLocalWorkspace(): LocalWorkspaceState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyWorkspaceState();
    const parsed = JSON.parse(raw) as Partial<LocalWorkspaceState>;
    const empty = createEmptyWorkspaceState();
    const shouldMigrateUsdToZar =
      typeof localStorage !== 'undefined' && !localStorage.getItem('moe_currency_zar_migrated_v1');
    const migrateCurr = (c?: string) => (shouldMigrateUsdToZar && (!c || c === 'USD') ? 'ZAR' : c || 'ZAR');

    const loadedSettings = {
      ...DEFAULT_SETTINGS,
      ...(parsed.settings ?? {}),
      currency: migrateCurr(parsed.settings?.currency),
    };

    const hydrated: LocalWorkspaceState = {
      orders: Array.isArray(parsed.orders)
        ? parsed.orders.map((o) => ({ ...o, currency: migrateCurr(o.currency) }))
        : empty.orders,
      screened: Array.isArray(parsed.screened) ? parsed.screened : empty.screened,
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : empty.reminders,
      contacts: Array.isArray(parsed.contacts) ? parsed.contacts : empty.contacts,
      suppliers: Array.isArray(parsed.suppliers)
        ? parsed.suppliers.map((s) => ({ ...s, currency: migrateCurr(s.currency) }))
        : empty.suppliers,
      notes: Array.isArray(parsed.notes) ? parsed.notes : empty.notes,
      templates: Array.isArray(parsed.templates) && parsed.templates.length > 0 ? parsed.templates : DEFAULT_TEMPLATES,
      habits: Array.isArray(parsed.habits) ? parsed.habits : empty.habits,
      signals: Array.isArray(parsed.signals) ? parsed.signals : empty.signals,
      proactiveSuggestions: Array.isArray(parsed.proactiveSuggestions)
        ? parsed.proactiveSuggestions
        : empty.proactiveSuggestions,
      invoices: Array.isArray(parsed.invoices)
        ? parsed.invoices.map((inv) => ({ ...inv, currency: migrateCurr(inv.currency) }))
        : empty.invoices,
      expenses: Array.isArray(parsed.expenses)
        ? parsed.expenses.map((exp) => ({ ...exp, currency: migrateCurr(exp.currency) }))
        : empty.expenses,
      meetings: Array.isArray(parsed.meetings) ? parsed.meetings : empty.meetings,
      importedGmailIds: Array.isArray(parsed.importedGmailIds) ? parsed.importedGmailIds : empty.importedGmailIds,
      chatHistory: Array.isArray(parsed.chatHistory) ? parsed.chatHistory : empty.chatHistory,
      iphoneEvents: Array.isArray(parsed.iphoneEvents) ? parsed.iphoneEvents : empty.iphoneEvents,
      memories: Array.isArray(parsed.memories) ? parsed.memories : empty.memories,
      automations: Array.isArray(parsed.automations) ? parsed.automations : empty.automations,
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : empty.auditLog,
      settings: loadedSettings,
    };

    if (shouldMigrateUsdToZar) {
      try {
        localStorage.setItem('moe_currency_zar_migrated_v1', '1');
      } catch {
        // ignore storage quota errors
      }
    }
    return hydrated;
  } catch {
    return createEmptyWorkspaceState();
  }
}

export function saveLocalWorkspace(state: LocalWorkspaceState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Failed to persist local vault:', err);
  }
}

export function wipeLocalWorkspace(): LocalWorkspaceState {
  localStorage.removeItem(STORAGE_KEY);
  return createEmptyWorkspaceState();
}

export function getLocalVaultByteSize(): number {
  const raw = localStorage.getItem(STORAGE_KEY) || '';
  return new Blob([raw]).size;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function createId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getNextInvoiceNumber(invoices: InvoiceRecord[]): string {
  let maxNum = 100;
  for (const inv of invoices) {
    const match = String(inv.invoiceNumber || '').match(/(\d+)/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (!Number.isNaN(n) && n > maxNum) maxNum = n;
    }
  }
  return `INV-${maxNum + 1}`;
}

export function getInvoiceCollectedAmount(inv: InvoiceRecord): number {
  if (inv.status === 'paid') return Number(inv.total) || 0;
  if (inv.status === 'deposit_paid') {
    const dep = inv.depositAmount !== undefined ? Number(inv.depositAmount) : (Number(inv.total) || 0) * 0.5;
    return Math.min(Number(inv.total) || 0, Math.max(0, dep));
  }
  return 0;
}

export function getInvoiceBalanceDue(inv: InvoiceRecord): number {
  return Math.max(0, (Number(inv.total) || 0) - getInvoiceCollectedAmount(inv));
}

export function normalizePhoneDigits(phone: string): string {
  return (phone || '').replace(/[^\d]/g, '');
}

export function findContactByPhone(contacts: CrmContact[], phone: string): CrmContact | undefined {
  const target = normalizePhoneDigits(phone);
  if (target.length < 6) return undefined;
  const tail = target.slice(-9);
  return contacts.find((c) => {
    const digits = normalizePhoneDigits(c.whatsappPhone);
    return digits.length >= 6 && (digits === target || digits.slice(-9) === tail);
  });
}

export function buildWhatsAppLink(phone: string, text: string): string {
  const digits = normalizePhoneDigits(phone);
  const encoded = encodeURIComponent(text);
  if (digits.length >= 7) {
    return `https://wa.me/${digits}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

export function formatDialablePhone(phone: string): string {
  const trimmed = (phone || '').trim();
  if (!trimmed) return '';
  const hasPlus = trimmed.startsWith('+');
  const digits = normalizePhoneDigits(trimmed);
  if (!digits) return '';
  return hasPlus ? `+${digits}` : digits;
}

export function buildTelLink(phone: string): string {
  const dialable = formatDialablePhone(phone);
  return dialable ? `tel:${dialable}` : 'tel:';
}

export function buildSmsLink(phone: string, body?: string): string {
  const dialable = formatDialablePhone(phone);
  if (!body?.trim()) return `sms:${dialable}`;
  // iOS Safari supports sms:+12345?&body=... reliably across versions
  return `sms:${dialable}?&body=${encodeURIComponent(body.trim())}`;
}

export function buildFaceTimeAudioLink(phone: string): string {
  const dialable = formatDialablePhone(phone);
  return dialable ? `facetime-audio:${dialable}` : 'facetime-audio:';
}

export function searchContacts(contacts: CrmContact[], query: string): CrmContact[] {
  const clean = (query || '').trim().toLowerCase();
  if (!clean) return contacts.slice(0, 10);
  const queryDigits = normalizePhoneDigits(clean);

  const scored = contacts
    .map((c) => {
      const name = c.name.toLowerCase();
      const company = c.company.toLowerCase();
      const email = c.email.toLowerCase();
      const phoneDigits = normalizePhoneDigits(c.whatsappPhone);
      let score = 0;

      if (name === clean) score += 100;
      else if (name.startsWith(clean)) score += 70;
      else if (name.includes(clean)) score += 50;

      if (company && company === clean) score += 80;
      else if (company && company.includes(clean)) score += 40;

      if (email && email.includes(clean)) score += 35;

      if (queryDigits.length >= 4 && phoneDigits.includes(queryDigits)) score += 60;

      // Multi-word partial match (e.g. "alex apex")
      const tokens = clean.split(/\s+/).filter((t) => t.length >= 2);
      if (tokens.length > 1) {
        const hay = `${name} ${company} ${email} ${c.notes.toLowerCase()}`;
        const matched = tokens.filter((t) => hay.includes(t)).length;
        if (matched === tokens.length) score += 45;
        else if (matched > 0) score += matched * 12;
      }

      return { contact: c, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.map((entry) => entry.contact);
}

function unescapeVCardValue(val: string): string {
  return val
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

export function parseVCardContacts(vcfText: string): Array<{
  name: string;
  company: string;
  whatsappPhone: string;
  email: string;
  notes: string;
}> {
  if (!vcfText?.trim()) return [];
  // Unfold RFC vCard wrapped lines (CRLF or LF followed by space/tab)
  const unfolded = vcfText.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const blocks = unfolded.split(/BEGIN:VCARD/i).slice(1);
  const parsed: Array<{
    name: string;
    company: string;
    whatsappPhone: string;
    email: string;
    notes: string;
  }> = [];

  for (const block of blocks) {
    const endIdx = block.search(/END:VCARD/i);
    const body = endIdx >= 0 ? block.slice(0, endIdx) : block;
    const lines = body.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

    let fullName = '';
    let structuredName = '';
    let company = '';
    let email = '';
    let notes = '';
    const phones: Array<{ value: string; isMobile: boolean }> = [];

    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const rawKey = line.slice(0, colonIdx).toUpperCase();
      const rawVal = line.slice(colonIdx + 1).trim();
      if (!rawVal) continue;

      // Strip iCloud item prefixes like ITEM1.TEL
      const keyNoItem = rawKey.replace(/^ITEM\d+\./, '');
      const baseKey = keyNoItem.split(';')[0];

      if (baseKey === 'FN' && !fullName) {
        fullName = unescapeVCardValue(rawVal);
      } else if (baseKey === 'N' && !structuredName) {
        const parts = rawVal.split(';').map((p) => unescapeVCardValue(p)).filter(Boolean);
        // N is Family;Given;Additional;Prefix;Suffix
        if (parts.length >= 2) {
          structuredName = `${parts[1]} ${parts[0]}`.trim();
        } else if (parts.length === 1) {
          structuredName = parts[0];
        }
      } else if (baseKey === 'ORG' && !company) {
        company = rawVal
          .split(';')
          .map((p) => unescapeVCardValue(p))
          .filter(Boolean)
          .join(' · ');
      } else if (baseKey === 'TEL') {
        const cleanNum = unescapeVCardValue(rawVal);
        if (cleanNum) {
          phones.push({
            value: cleanNum,
            isMobile: /CELL|IPHONE|MOBILE|PREF/i.test(keyNoItem),
          });
        }
      } else if (baseKey === 'EMAIL' && !email) {
        email = unescapeVCardValue(rawVal);
      } else if (baseKey === 'NOTE' && !notes) {
        notes = unescapeVCardValue(rawVal).slice(0, 300);
      }
    }

    const bestPhone = phones.find((p) => p.isMobile)?.value || phones[0]?.value || '';
    const resolvedName = fullName || structuredName || company || bestPhone || email;
    if (!resolvedName || (!bestPhone && !email && !fullName)) continue;

    parsed.push({
      name: resolvedName,
      company,
      whatsappPhone: bestPhone,
      email,
      notes: notes || 'Imported from Phone Book (.vcf)',
    });
  }

  return parsed;
}

export function mergeContactsDeduplicated(
  existing: CrmContact[],
  incoming: Array<{
    name: string;
    company: string;
    whatsappPhone: string;
    email: string;
    notes: string;
    stage?: CrmContact['stage'];
    googleResourceName?: string;
    googleEtag?: string;
  }>
): { merged: CrmContact[]; addedCount: number; skippedCount: number } {
  const updatedExisting = existing.map((c) => ({ ...c }));
  const byPhoneTail = new Map<string, number>();
  const byEmail = new Map<string, number>();
  const byName = new Map<string, number>();

  updatedExisting.forEach((c, idx) => {
    const digits = normalizePhoneDigits(c.whatsappPhone);
    if (digits.length >= 7) byPhoneTail.set(digits.slice(-9), idx);
    const emailNorm = c.email.trim().toLowerCase();
    if (emailNorm) byEmail.set(emailNorm, idx);
    const nameNorm = c.name.trim().toLowerCase();
    if (nameNorm) byName.set(nameNorm, idx);
  });

  const additions: CrmContact[] = [];
  let skippedCount = 0;

  for (const item of incoming) {
    const phoneDigits = normalizePhoneDigits(item.whatsappPhone);
    const phoneTail = phoneDigits.length >= 7 ? phoneDigits.slice(-9) : '';
    const emailNorm = item.email.trim().toLowerCase();
    const nameNorm = item.name.trim().toLowerCase();

    const matchedIdx =
      (phoneTail && byPhoneTail.has(phoneTail) ? byPhoneTail.get(phoneTail) : undefined) ??
      (emailNorm && byEmail.has(emailNorm) ? byEmail.get(emailNorm) : undefined) ??
      (!phoneTail && !emailNorm && nameNorm && byName.has(nameNorm) ? byName.get(nameNorm) : undefined);

    if (matchedIdx !== undefined) {
      // Backfill Google resourceName/etag onto already-saved local contacts so future edits sync seamlessly
      if (item.googleResourceName && !updatedExisting[matchedIdx].googleResourceName) {
        updatedExisting[matchedIdx].googleResourceName = item.googleResourceName;
        updatedExisting[matchedIdx].googleEtag = item.googleEtag;
      }
      skippedCount += 1;
      continue;
    }

    const newIndex = -(additions.length + 1);
    if (phoneTail) byPhoneTail.set(phoneTail, newIndex);
    if (emailNorm) byEmail.set(emailNorm, newIndex);
    if (nameNorm) byName.set(nameNorm, newIndex);

    additions.push({
      id: createId('crm'),
      name: item.name.trim() || 'Contact',
      company: item.company.trim(),
      whatsappPhone: item.whatsappPhone.trim(),
      email: item.email.trim(),
      stage: item.stage || 'active',
      nextFollowUpAt: '',
      notes: item.notes.trim(),
      lastOrderTotal: 0,
      googleResourceName: item.googleResourceName,
      googleEtag: item.googleEtag,
      createdAt: new Date().toISOString(),
    });
  }

  return {
    merged: [...additions, ...updatedExisting],
    addedCount: additions.length,
    skippedCount,
  };
}

export function createBehaviorSignal(eventType: string, summary: string): BehaviorSignal {
  const now = new Date();
  return {
    id: createId('sig'),
    eventType,
    hourOfDay: now.getHours(),
    dayOfWeek: now.getDay(),
    summary,
    timestamp: now.toISOString(),
  };
}

export function buildActiveHabitsSummary(state: LocalWorkspaceState): string {
  const active = state.habits.filter((h) => h.active);
  if (active.length === 0) return '';
  const ordered = [...active].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  return ordered.map((h) => `- [${h.category}${h.pinned ? ', pinned' : ''}] ${h.rule}`).join('\n');
}

export function buildCompactWorkspaceContext(
  state: LocalWorkspaceState,
  extras?: {
    unreadGmailCount?: number;
    nextEvents?: string[];
    iphoneContext?: IphoneLiveContext;
  }
): string {
  const pendingOrders = state.orders.filter((o) => o.status === 'new' || o.status === 'confirmed');
  const pendingScreened = state.screened.filter((s) => s.status === 'awaiting_identity' || s.status === 'screened_ready');
  const openReminders = state.reminders.filter((r) => !r.completed);
  const unpaidInvoices = state.invoices.filter((i) => i.status !== 'paid');
  const unpaidTotal = unpaidInvoices.reduce((acc, inv) => acc + getInvoiceBalanceDue(inv), 0);
  const depositPaidCount = state.invoices.filter((i) => i.status === 'deposit_paid').length;
  const totalExpenses = state.expenses.reduce((acc, e) => acc + e.amount, 0);

  const lines = [
    `Current local date/time: ${new Date().toLocaleString()}`,
    `WhatsApp Orders pending: ${pendingOrders.length}${pendingOrders.length > 0 ? ` (${pendingOrders.slice(0, 4).map((o) => `${o.customerName}: ${o.currency} ${o.estimatedTotal}${o.apparelSpecs?.productionStage ? ` [${o.apparelSpecs.productionStage}]` : ''}`).join('; ')})` : ''}`,
    `Unknown callers/messages awaiting decision: ${pendingScreened.length}${pendingScreened.length > 0 ? ` (${pendingScreened.slice(0, 3).map((s) => `${s.claimedName || s.phoneNumber}: ${s.recommendation}`).join('; ')})` : ''}`,
    `Open reminders/tasks: ${openReminders.length}${openReminders.length > 0 ? ` (${openReminders.slice(0, 4).map((r) => r.title).join('; ')})` : ''}`,
    `Phone Book / CRM contacts saved: ${state.contacts.length} (use lookupContact to search all, addCrmContact to create new contacts, and updateContact to modify existing contacts)`,
    `Unpaid invoice balance: ${unpaidInvoices.length} invoice(s) (${depositPaidCount} with 50% deposit paid, balance due ${state.settings.currency} ${unpaidTotal.toFixed(2)}); Recorded expenses: ${state.settings.currency} ${totalExpenses.toFixed(2)}`,
  ];

  if (extras?.iphoneContext) {
    const ctx = extras.iphoneContext;
    const statusBits = [
      ctx.isInstalledPwa ? 'Installed App Mode (Standalone)' : 'Browser Mode',
      ctx.isIOS ? 'iPhone/iOS' : 'Desktop/Web',
      ctx.isOnline ? `Online${ctx.networkType ? ` (${ctx.networkType})` : ''}` : 'Offline',
      ctx.batteryLevel !== undefined
        ? `Battery ${Math.round(ctx.batteryLevel * 100)}%${ctx.batteryCharging ? ' (charging)' : ''}`
        : null,
      ctx.locationLabel ? `Location: ${ctx.locationLabel}` : null,
      ctx.lastForegroundSyncAt ? `Last foreground sync: ${new Date(ctx.lastForegroundSyncAt).toLocaleTimeString()}` : null,
    ].filter(Boolean);
    lines.push(`Live iPhone / Device Status: ${statusBits.join(' · ')}`);
  }

  if (state.iphoneEvents && state.iphoneEvents.length > 0) {
    lines.push(
      `Recent iPhone Activity Feed (from Apple Shortcuts Automations, Share Sheet & Device Bridge):\n${state.iphoneEvents
        .slice(0, 8)
        .map((ev) => `• [${new Date(ev.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} | ${ev.type.toUpperCase()} | ${ev.source}] ${ev.title}${ev.detail ? ` — ${ev.detail.slice(0, 140)}` : ''}`)
        .join('\n')}`
    );
  }

  if (extras?.unreadGmailCount !== undefined) {
    lines.push(`Connected Gmail unread emails: ${extras.unreadGmailCount} (use searchGmail or draftOrSendGmail tools)`);
  }
  if (extras?.nextEvents && extras.nextEvents.length > 0) {
    lines.push(`Upcoming Calendar events: ${extras.nextEvents.slice(0, 5).join('; ')} (use listCalendarEvents or scheduleCalendarEvent tools)`);
  }
  if (state.suppliers.length > 0) {
    lines.push(
      `Saved Blank/Fabric Suppliers (${state.suppliers.length}):\n${state.suppliers
        .slice(0, 8)
        .map((sp) => `• ${sp.supplierName} — ${sp.garmentName} (${sp.fabricGsm}): ${state.settings.currency} ${sp.unitCost}/pc, MOQ ${sp.moq}, ${sp.leadTimeDays}d lead`)
        .join('\n')}`
    );
  }
  if (state.contacts.length > 0) {
    const dialable = state.contacts.slice(0, 30);
    lines.push(
      `Phone Book Directory Preview (use lookupContact to search all ${state.contacts.length} contacts):\n${dialable
        .map((c) => `• ${c.name}${c.company ? ` (${c.company})` : ''}: ${c.whatsappPhone || 'no phone'}${c.email ? ` | ${c.email}` : ''}${c.googleResourceName ? ' [Google Synced]' : ''}`)
        .join('\n')}`
    );
  }
  if (state.memories && state.memories.length > 0) {
    const orderedMem = [...state.memories].sort((a, b) => Number(b.pinned) - Number(a.pinned));
    lines.push(
      `Personal Memory Graph (${state.memories.length} saved — use saveMemory/searchMemory/updateMemory tools):\n${orderedMem
        .slice(0, 15)
        .map((m) => `• [${m.category} | ${m.kind}${m.pinned ? ' | pinned' : ''}] ${m.fact}`)
        .join('\n')}`
    );
  }
  if (state.automations && state.automations.length > 0) {
    const activeAuto = state.automations.filter((a) => a.status === 'active');
    lines.push(
      `Configured Automations: ${activeAuto.length} active / ${state.automations.length} total (${state.automations
        .slice(0, 5)
        .map((a) => `${a.name} [${a.triggerSchedule}, ${a.status}]`)
        .join('; ')})`
    );
  }
  if (state.notes.length > 0) {
    lines.push(
      `Knowledge Vault snippets:\n${state.notes
        .slice(0, 5)
        .map((n) => `• ${n.title} [${n.folder}]: ${n.content.slice(0, 180)}`)
        .join('\n')}`
    );
  }
  return lines.join('\n');
}

export function formatCurrency(amount: number, currency = 'ZAR'): string {
  const numeric = Number.isFinite(amount) ? amount : 0;
  const code = (currency || 'ZAR').toUpperCase();
  if (code === 'ZAR') {
    const absFormatted = new Intl.NumberFormat('en-GB', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Math.abs(numeric));
    return numeric < 0 ? `-R ${absFormatted}` : `R ${absFormatted}`;
  }
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: code,
      maximumFractionDigits: 2,
    }).format(numeric);
  } catch {
    return `${code} ${numeric.toFixed(2)}`;
  }
}

export function formatEftBankingBlock(settings: AssistantSettings, reference?: string): string {
  if (!settings.bankName?.trim() && !settings.bankAccountNumber?.trim()) return '';
  const lines = ['EFT Banking Details:'];
  if (settings.bankName?.trim()) lines.push(`• Bank: ${settings.bankName.trim()}`);
  if (settings.bankAccountHolder?.trim()) lines.push(`• Account Holder: ${settings.bankAccountHolder.trim()}`);
  if (settings.bankAccountNumber?.trim()) lines.push(`• Account No: ${settings.bankAccountNumber.trim()}`);
  if (settings.bankBranchCode?.trim()) lines.push(`• Branch Code: ${settings.bankBranchCode.trim()}`);
  if (settings.bankAccountType?.trim()) lines.push(`• Account Type: ${settings.bankAccountType.trim()}`);
  if (reference || settings.bankPaymentReferenceHint?.trim()) {
    lines.push(`• Reference: ${reference || settings.bankPaymentReferenceHint.trim()}`);
  }
  if (settings.vatEnabled && settings.vatNumber?.trim()) {
    lines.push(`• VAT Reg No: ${settings.vatNumber.trim()}`);
  }
  return lines.join('\n');
}
