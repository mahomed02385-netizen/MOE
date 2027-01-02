import type { LocalWorkspaceState, WorkspaceSection } from '../types';
import { buildWhatsAppLink, formatCurrency } from './localVault';
import {
  findLuxuryOutfitByQuery,
  getActiveMoeOutfit,
  setMoeDayOfYearGlobal,
  type MoePoseId,
} from './moeWardrobe';

export interface MoeSuperpowerResult {
  handled: boolean;
  replyText: string;
  pose?: MoePoseId;
  navigateTo?: WorkspaceSection;
  whatsappUrl?: string;
  addReminder?: { title: string; priority: 'high' | 'normal' | 'low'; dueAt?: string };
  addOrder?: { customerName: string; summary: string; estimatedTotal?: number };
}

export interface ProactiveExecutiveAction {
  badge: string;
  title: string;
  detail: string;
  ctaLabel: string;
  spokenNote: string;
  whatsappUrl?: string;
  navigateTo?: WorkspaceSection;
}

export function buildInstantCeoBriefText(workspace: LocalWorkspaceState): string {
  const honorific = workspace.settings.honorific || 'sir';
  const currency = workspace.settings.currency || 'ZAR';
  const activeOrders = workspace.orders.filter(
    (o) => o.status === 'new' || o.status === 'confirmed'
  );
  const unpaidInvoices = workspace.invoices.filter((i) => i.status !== 'paid');
  const unpaidSum = unpaidInvoices.reduce((s, i) => s + i.total, 0);
  const openTasks = workspace.reminders.filter((r) => !r.completed);
  const pendingCalls = workspace.screened.filter(
    (s) => s.status === 'awaiting_identity' || s.status === 'screened_ready'
  );

  const parts: string[] = [`Executive pulse ready, ${honorific}.`];

  if (activeOrders.length > 0) {
    parts.push(
      `You have ${activeOrders.length} active garment ${activeOrders.length === 1 ? 'order' : 'orders'} in the pipeline.`
    );
  } else {
    parts.push('Your order queue is completely clear.');
  }

  if (unpaidInvoices.length > 0) {
    parts.push(
      `${unpaidInvoices.length} unpaid ${unpaidInvoices.length === 1 ? 'invoice totaling' : 'invoices totaling'} ${formatCurrency(unpaidSum, currency)}.`
    );
  }

  if (openTasks.length > 0) {
    const topTask = openTasks.find((t) => t.priority === 'high') || openTasks[0];
    parts.push(
      `${openTasks.length} open ${openTasks.length === 1 ? 'task' : 'tasks'} — top priority: ${topTask.title}.`
    );
  } else {
    parts.push('Zero overdue reminders.');
  }

  if (pendingCalls.length > 0) {
    parts.push(`${pendingCalls.length} screened ${pendingCalls.length === 1 ? 'caller awaits' : 'callers await'} your verdict.`);
  }

  return parts.join(' ');
}

export function buildMorningBossBrief(workspace: LocalWorkspaceState): string {
  const honorific = workspace.settings.honorific || 'sir';
  const outfit = getActiveMoeOutfit();
  const pulse = buildInstantCeoBriefText(workspace);
  const topAction = getProactiveExecutiveAction(workspace);
  return `Good morning, ${honorific}. Morning Boss Mode active — Day ${outfit.dayOfYear} of 365 in ${outfit.brandHouse} ${outfit.colorwayName} with ${outfit.rayBanModel}. ${pulse} Recommended first move: ${topAction.title}.`;
}

export function buildEndOfDayCloseoutBrief(workspace: LocalWorkspaceState): string {
  const honorific = workspace.settings.honorific || 'sir';
  const currency = workspace.settings.currency || 'ZAR';
  const newOrders = workspace.orders.filter((o) => o.status === 'new');
  const unpaid = workspace.invoices.filter((i) => i.status !== 'paid');
  const unpaidTotal = unpaid.reduce((s, i) => s + i.total, 0);
  const openHigh = workspace.reminders.filter((r) => !r.completed && r.priority === 'high');

  const lines = [`End-of-day closeout ready, ${honorific}.`];
  if (newOrders.length > 0) {
    lines.push(`${newOrders.length} new ${newOrders.length === 1 ? 'order still needs' : 'orders still need'} confirmation before tomorrow.`);
  } else {
    lines.push('Every incoming order is confirmed and accounted for.');
  }
  if (unpaid.length > 0) {
    lines.push(`${formatCurrency(unpaidTotal, currency)} remains outstanding across ${unpaid.length} ${unpaid.length === 1 ? 'invoice' : 'invoices'} — I have your WhatsApp follow-ups queued.`);
  } else {
    lines.push('All client invoices are settled.');
  }
  if (openHigh.length > 0) {
    lines.push(`Carrying over ${openHigh.length} high-priority ${openHigh.length === 1 ? 'item' : 'items'}: ${openHigh[0].title}.`);
  } else {
    lines.push('No high-priority tasks left hanging. Ready to stand down whenever you are.');
  }
  return lines.join(' ');
}

export function buildTopInvoiceChaser(workspace: LocalWorkspaceState): {
  label: string;
  detail: string;
  href: string;
  spokenNote: string;
} | null {
  const unpaid = [...workspace.invoices]
    .filter((i) => i.status !== 'paid')
    .sort((a, b) => b.total - a.total);
  const top = unpaid[0];
  if (!top) return null;

  const contact = workspace.contacts.find(
    (c) => c.name.toLowerCase() === top.clientName.toLowerCase()
  );
  const eftLine = workspace.settings.bankAccountNumber
    ? ` EFT: ${workspace.settings.bankName || 'Bank'} Acc ${workspace.settings.bankAccountNumber} (Ref: ${top.invoiceNumber}).`
    : '';
  const msg = `Good day ${top.clientName}, trust you are well. Following up on invoice ${top.invoiceNumber} (${formatCurrency(top.total, top.currency)}) from ${workspace.settings.businessName || 'our studio'}.${eftLine} Thank you!`;

  return {
    label: `Chase ${top.clientName}`,
    detail: `${top.invoiceNumber} · ${formatCurrency(top.total, top.currency)}`,
    href: buildWhatsAppLink(contact?.whatsappPhone || '', msg),
    spokenNote: `Opening your WhatsApp follow-up for ${top.clientName} regarding invoice ${top.invoiceNumber} for ${formatCurrency(top.total, top.currency)}.`,
  };
}

/**
 * Proactive Autonomy Engine — continuously identifies the single highest-leverage
 * move in the user's workspace right now (what Siri never does).
 */
export function getProactiveExecutiveAction(
  workspace: LocalWorkspaceState
): ProactiveExecutiveAction {
  const honorific = workspace.settings.honorific || 'sir';

  // Priority 1: Highest unpaid invoice ready for instant WhatsApp EFT collection
  const chaser = buildTopInvoiceChaser(workspace);
  if (chaser) {
    return {
      badge: 'Cashflow Priority',
      title: chaser.label,
      detail: `${chaser.detail} — 1-tap WhatsApp EFT reminder ready`,
      ctaLabel: 'Send WhatsApp',
      spokenNote: chaser.spokenNote,
      whatsappUrl: chaser.href,
    };
  }

  // Priority 2: Unconfirmed new garment order
  const newOrder = workspace.orders.find((o) => o.status === 'new');
  if (newOrder) {
    const orderDetail =
      newOrder.items?.[0]?.name || newOrder.rawMessage?.slice(0, 64) || 'New garment order';
    return {
      badge: 'Order Queue',
      title: `Confirm ${newOrder.customerName}’s Order`,
      detail: `${orderDetail} awaiting confirmation`,
      ctaLabel: 'Open Orders',
      spokenNote: `Opening your orders queue so you can confirm ${newOrder.customerName}'s order immediately, ${honorific}.`,
      navigateTo: 'orders',
    };
  }

  // Priority 3: Screened caller waiting for decision
  const pendingCaller = workspace.screened.find(
    (s) => s.status === 'awaiting_identity' || s.status === 'screened_ready'
  );
  if (pendingCaller) {
    const callerLabel = pendingCaller.claimedName || pendingCaller.phoneNumber || 'Unknown caller';
    return {
      badge: 'Call Screener',
      title: `Review Screened Caller`,
      detail: `${callerLabel} awaiting verdict`,
      ctaLabel: 'Open Screener',
      spokenNote: `Opening your call screener for ${callerLabel}, ${honorific}.`,
      navigateTo: 'screener',
    };
  }

  // Priority 4: High-priority open reminder
  const urgentTask =
    workspace.reminders.find((r) => !r.completed && r.priority === 'high') ||
    workspace.reminders.find((r) => !r.completed);
  if (urgentTask) {
    return {
      badge: 'Top Priority Task',
      title: urgentTask.title,
      detail: 'Open reminder queued in your executive schedule',
      ctaLabel: 'View Schedule',
      spokenNote: `Your top priority right now is: ${urgentTask.title}, ${honorific}.`,
      navigateTo: 'schedule',
    };
  }

  // All clear: invite instant quote / apparel creation
  return {
    badge: 'All Clear',
    title: 'Zero Urgent Bottlenecks',
    detail: 'Launch Apparel Studio or draft a fresh 15% VAT ZAR quote',
    ctaLabel: 'Open Studio',
    spokenNote: `Everything is running clean with zero bottlenecks, ${honorific}. Opening the Apparel Studio.`,
    navigateTo: 'studio',
  };
}

/**
 * Instant Zero-Latency Executive Command Parser — executes in <20ms on-device
 * (works even offline or while switching API keys), powering both typed commands
 * and Hands-Free "Hey M.O.E." wake-word commands.
 */
export function runInstantMoeCommand(
  rawText: string,
  workspace: LocalWorkspaceState
): MoeSuperpowerResult {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const honorific = workspace.settings.honorific || 'sir';

  // 1. 365-Day Luxury Wardrobe & Ray-Ban Exclusive Commands
  if (
    /\b(wear|put on|dress|switch to|change outfit|next outfit|prev(?:ious)? outfit|random outfit|surprise outfit|day\s*#?\d{1,3}|ray[\s-]?ban|wayfarer|aviator|clubmaster|caravan|round metal|justin|shades|sunglasses|dior|tom ford|tomford|louis vuitton|lv|prada|gucci|balenciaga|herm[eè]s|saint laurent|ysl|loro piana|brunello|cucinelli|bottega|givenchy|fendi|versace|burberry|valentino|moncler|amiri|fear of god|zegna|off[\s-]?white|celine|mcqueen|chrome hearts)\b/i.test(
      lower
    )
  ) {
    const matched = findLuxuryOutfitByQuery(lower);
    if (matched) {
      setMoeDayOfYearGlobal(matched.dayOfYear, true);
      return {
        handled: true,
        pose: 'outfit',
        replyText: `Right away, ${honorific}. Day ${matched.dayOfYear} of 365 — wearing ${matched.brandHouse} ${matched.colorwayName} with ${matched.rayBanModel}.`,
      };
    }
  }

  // 2. Multi-Step Executive Chain Macros
  if (/\b(morning boss|start my day|morning routine|morning mode)\b/i.test(lower)) {
    return {
      handled: true,
      pose: 'glasses',
      replyText: buildMorningBossBrief(workspace),
    };
  }
  if (/\b(end of day|closeout|close out|wrap up|eod)\b/i.test(lower)) {
    return {
      handled: true,
      pose: 'glasses',
      replyText: buildEndOfDayCloseoutBrief(workspace),
    };
  }
  if (/\b(what should i do|next move|top priority|proactive)\b/i.test(lower)) {
    const nextMove = getProactiveExecutiveAction(workspace);
    return {
      handled: true,
      pose: 'thumbsup',
      whatsappUrl: nextMove.whatsappUrl,
      replyText: nextMove.spokenNote,
    };
  }

  // 3. Expressive Memoji Pose & Gesture Commands
  if (/\b(wave|say hi|say hello|greet)\b/i.test(lower)) {
    return {
      handled: true,
      pose: 'wave',
      replyText: `Good day, ${honorific}. Standing by and fully at your service.`,
    };
  }
  if (/\b(thumbs up|approve|nice job|well done)\b/i.test(lower)) {
    return {
      handled: true,
      pose: 'thumbsup',
      replyText: `Consider it done, ${honorific}. Everything is moving smoothly.`,
    };
  }
  if (/\b(peace|wink|chill|vibe)\b/i.test(lower)) {
    return {
      handled: true,
      pose: 'peace',
      replyText: `Effortlessly handled, ${honorific}.`,
    };
  }
  if (/\b(think|thinking|ponder|focus)\b/i.test(lower)) {
    return {
      handled: true,
      pose: 'thinking',
      replyText: `Analyzing every angle for you, ${honorific}.`,
    };
  }
  if (/\b(adjust glasses|adjust shades|look sharp)\b/i.test(lower)) {
    return {
      handled: true,
      pose: 'glasses',
      replyText: `Sharp as ever, ${honorific}.`,
    };
  }

  // 4. Instant Reminder / Task creation ("Remind me to ...")
  const reminderMatch = text.match(/^(?:please\s+)?(?:remind me to|add (?:a )?(?:task|reminder)(?: to)?|todo:?)\s+(.+)$/i);
  if (reminderMatch && reminderMatch[1]?.trim()) {
    const title = reminderMatch[1].trim().replace(/[.?!]+$/, '');
    const isUrgent = /\b(urgent|asap|today|now|immediately|important)\b/i.test(title);
    return {
      handled: true,
      pose: 'thumbsup',
      addReminder: {
        title,
        priority: isUrgent ? 'high' : 'normal',
      },
      replyText: `Added to your reminders, ${honorific}: "${title}".`,
    };
  }

  // 5. Instant WhatsApp / Garment Order Capture ("Log order ..." / "New order ...")
  const orderMatch = text.match(/^(?:log|add|new|create)\s+(?:an?\s+)?order(?:\s+for)?\s+(.+)$/i);
  if (orderMatch && orderMatch[1]?.trim()) {
    const rawOrder = orderMatch[1].trim();
    const parts = rawOrder.split(/\s+[-–:]\s+|\s+for\s+/i);
    const customerName = parts.length > 1 ? parts[parts.length - 1].trim() : 'Direct Client';
    const summary = parts[0].trim();
    return {
      handled: true,
      pose: 'thumbsup',
      addOrder: { customerName, summary },
      replyText: `Order logged immediately, ${honorific}: ${summary} for ${customerName}.`,
    };
  }

  // 6. Instant CEO Pulse / Executive Briefing / Business Stats
  if (
    /\b(brief me|briefing|ceo pulse|my stats|my status|how is business|how's business|summary|what's on my plate|unpaid|invoices|my orders|my tasks)\b/i.test(
      lower
    )
  ) {
    return {
      handled: true,
      pose: 'glasses',
      replyText: buildInstantCeoBriefText(workspace),
    };
  }

  // 7. Instant WhatsApp Invoice Chase
  if (/\b(chase invoice|follow up|whatsapp client|collect payment)\b/i.test(lower)) {
    const chaser = buildTopInvoiceChaser(workspace);
    if (chaser) {
      return {
        handled: true,
        pose: 'thumbsup',
        whatsappUrl: chaser.href,
        replyText: chaser.spokenNote,
      };
    }
    return {
      handled: true,
      pose: 'peace',
      replyText: `All invoices are settled, ${honorific}. Nothing overdue to chase.`,
    };
  }

  // 8. Instant Navigation shortcuts
  const navMap: Array<{ re: RegExp; section: WorkspaceSection; label: string }> = [
    { re: /\bopen\s+(?:whatsapp\s+)?orders?\b/i, section: 'orders', label: 'WhatsApp Orders' },
    { re: /\bopen\s+(?:design|apparel|studio)\b/i, section: 'studio', label: 'Design & Apparel Studio' },
    { re: /\bopen\s+(?:invoices?|quotes?|billing|vat|finance)\b/i, section: 'finance', label: 'Quotes & Invoices' },
    { re: /\bopen\s+(?:calendar|schedule|reminders?|tasks?)\b/i, section: 'schedule', label: 'Schedule & Reminders' },
    { re: /\bopen\s+(?:contacts?|phone\s*book|crm|dialer)\b/i, section: 'crm', label: 'Phone Book & CRM' },
    { re: /\bopen\s+(?:screener|calls?)\b/i, section: 'screener', label: 'Call Screener' },
    { re: /\bopen\s+(?:mail|gmail|inbox|comms?)\b/i, section: 'communications', label: 'Communications' },
    { re: /\bopen\s+(?:memory|vault|notes?)\b/i, section: 'memory', label: 'Personal Memory' },
  ];

  for (const nav of navMap) {
    if (nav.re.test(lower)) {
      return {
        handled: true,
        pose: 'glasses',
        navigateTo: nav.section,
        replyText: `Opening ${nav.label} right now, ${honorific}.`,
      };
    }
  }

  // 9. Outfit Check
  if (/\b(what are you wearing|your outfit|your look|drip check)\b/i.test(lower)) {
    const current = getActiveMoeOutfit();
    return {
      handled: true,
      pose: 'outfit',
      replyText: `Day ${current.dayOfYear} of 365 — wearing ${current.brandHouse} ${current.colorwayName} styled exclusively with ${current.rayBanModel}, ${honorific}.`,
    };
  }

  return { handled: false, replyText: '' };
}
