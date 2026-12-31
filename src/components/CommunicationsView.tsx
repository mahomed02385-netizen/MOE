import { useMemo, useState } from 'react';
import {
  Copy,
  ExternalLink,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AssistantSettings,
  ConfirmActionState,
  CrmContact,
  GmailMessageSummary,
  QuickTemplate,
  VaultNote,
} from '../types';
import { buildWhatsAppLink, createId } from '../services/localVault';

interface Props {
  gmailConnected: boolean;
  gmailMessages: GmailMessageSummary[];
  isLoadingGmail: boolean;
  gmailError: string | null;
  onRefreshGmail: (query?: string) => void;
  onConnectGoogle: () => void;
  onSendEmailConfirmed: (payload: { to: string; subject: string; body: string; threadId?: string }) => Promise<void>;
  onRequestConfirm: (action: ConfirmActionState) => void;
  contacts: CrmContact[];
  notes: VaultNote[];
  templates: QuickTemplate[];
  settings: AssistantSettings;
  habitsText: string;
  onAddTemplate: (tpl: QuickTemplate) => void;
  onDeleteTemplate: (id: string) => void;
  onLogSignal: (eventType: string, summary: string) => void;
}

export function CommunicationsView({
  gmailConnected,
  gmailMessages,
  isLoadingGmail,
  gmailError,
  onRefreshGmail,
  onConnectGoogle,
  onSendEmailConfirmed,
  onRequestConfirm,
  contacts,
  notes,
  templates,
  settings,
  habitsText,
  onAddTemplate,
  onDeleteTemplate,
  onLogSignal,
}: Props) {
  const [activeTab, setActiveTab] = useState<'gmail' | 'whatsapp' | 'templates'>('gmail');
  const [gmailSearch, setGmailSearch] = useState('');
  const [selectedEmail, setSelectedEmail] = useState<GmailMessageSummary | null>(null);

  // Composer state
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [emailGoal, setEmailGoal] = useState('');
  const [emailTone, setEmailTone] = useState('professional');
  const [isDraftingEmail, setIsDraftingEmail] = useState(false);

  // WhatsApp drafter state
  const [waPhone, setWaPhone] = useState('');
  const [waRecipientName, setWaRecipientName] = useState('');
  const [waGoal, setWaGoal] = useState('');
  const [waTone, setWaTone] = useState('concise');
  const [waBody, setWaBody] = useState('');
  const [isDraftingWa, setIsDraftingWa] = useState(false);
  const [copiedWa, setCopiedWa] = useState(false);

  // Template creator state
  const [tplName, setTplName] = useState('');
  const [tplChannel, setTplChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [tplBody, setTplBody] = useState('');
  const [error, setError] = useState<string | null>(null);

  const vaultSnippets = useMemo(
    () => notes.slice(0, 5).map((n) => `${n.title}: ${n.content.slice(0, 220)}`).join('\n'),
    [notes]
  );

  const handleSelectEmail = (msg: GmailMessageSummary) => {
    setSelectedEmail(msg);
    const match = msg.from.match(/<([^>]+)>/);
    setEmailTo(match ? match[1] : msg.from);
    setEmailSubject(msg.subject.startsWith('Re:') ? msg.subject : `Re: ${msg.subject}`);
    setEmailBody('');
    setEmailGoal('');
  };

  const handleDraftWithAi = async (channel: 'email' | 'whatsapp') => {
    setError(null);
    if (channel === 'email') setIsDraftingEmail(true);
    else setIsDraftingWa(true);

    try {
      const res = await fetch('/api/draft/compose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          recipientName: channel === 'email' ? emailTo : waRecipientName,
          context: channel === 'email' ? emailGoal : waGoal,
          tone: channel === 'email' ? emailTone : waTone,
          originalMessage: channel === 'email' ? selectedEmail?.body?.slice(0, 1200) : undefined,
          habitsText,
          vaultSnippets,
          ownerName: settings.ownerName,
          businessName: settings.businessName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to compose draft.');

      if (channel === 'email') {
        if (data.subject && !emailSubject.trim()) setEmailSubject(data.subject);
        setEmailBody(data.body || '');
        onLogSignal('draft_email', `Drafted ${emailTone} email (${emailGoal || 'reply'})`);
      } else {
        setWaBody(data.body || '');
        onLogSignal('draft_whatsapp', `Drafted ${waTone} WhatsApp message`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate draft.');
    } finally {
      if (channel === 'email') setIsDraftingEmail(false);
      else setIsDraftingWa(false);
    }
  };

  const handleTriggerSendEmail = () => {
    if (!emailTo.trim() || !emailSubject.trim() || !emailBody.trim()) {
      setError('Recipient, subject, and email body are all required before sending.');
      return;
    }
    setError(null);
    onRequestConfirm({
      title: 'Send Email via Gmail?',
      description: 'Review the exact recipient and message below. MOE will never send emails without your explicit confirmation.',
      details: [
        { label: 'To', value: emailTo.trim() },
        { label: 'Subject', value: emailSubject.trim() },
        { label: 'Message Preview', value: emailBody.trim().slice(0, 260) + (emailBody.length > 260 ? '…' : '') },
      ],
      confirmLabel: 'Confirm & Send Email',
      onConfirm: async () => {
        await onSendEmailConfirmed({
          to: emailTo.trim(),
          subject: emailSubject.trim(),
          body: emailBody.trim(),
          threadId: selectedEmail?.threadId,
        });
        onLogSignal('send_email', `Sent ${emailTone} email to ${emailTo.trim()}`);
        setEmailBody('');
        setEmailGoal('');
      },
    });
  };

  const handleAddTemplate = () => {
    if (!tplName.trim() || !tplBody.trim()) return;
    onAddTemplate({
      id: createId('tpl'),
      name: tplName.trim(),
      channel: tplChannel,
      body: tplBody.trim(),
    });
    setTplName('');
    setTplBody('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 rounded-lg bg-[#111827] p-1 border border-[#1F2A3E]">
          {(
            [
              ['gmail', 'Live Gmail Inbox'],
              ['whatsapp', 'WhatsApp Drafter'],
              ['templates', 'Quick Templates'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTab === id ? 'bg-[#1D2B44] text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab === 'gmail' && gmailConnected && (
          <button
            type="button"
            onClick={() => onRefreshGmail(gmailSearch)}
            disabled={isLoadingGmail}
            className="inline-flex items-center gap-2 rounded-lg border border-[#24324B] bg-[#111827] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/50 hover:text-white whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoadingGmail ? 'animate-spin' : ''}`} />
            Refresh Inbox
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
          {error}
        </div>
      )}

      {activeTab === 'gmail' && (
        <>
          {!gmailConnected ? (
            <div className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-10 text-center">
              <Mail className="mx-auto h-8 w-8 text-cyan-400" />
              <h2 className="mt-3 font-display text-lg font-semibold text-white">
                Connect Google Workspace to Read &amp; Send Gmail
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
                You are currently in Local-Only Privacy Mode. Sign in with Google to view live Gmail threads, scan for order emails, and send AI-assisted replies with confirmation.
              </p>
              <button
                type="button"
                onClick={onConnectGoogle}
                className="mt-5 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400"
              >
                Sign in with Google
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Inbox List */}
              <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-4 lg:col-span-5">
                <div className="flex gap-2 pb-3 border-b border-[#1F2A3E]">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={gmailSearch}
                      onChange={(e) => setGmailSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') onRefreshGmail(gmailSearch);
                      }}
                      placeholder="Search Gmail (e.g. order, invoice)..."
                      className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] py-2 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => onRefreshGmail(gmailSearch)}
                    className="rounded-lg bg-[#1B273D] px-3 py-2 text-xs font-medium text-cyan-300 hover:bg-[#243452]"
                  >
                    Search
                  </button>
                </div>

                {gmailError && (
                  <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                    {gmailError}
                  </div>
                )}

                <div className="mt-3 max-h-[540px] space-y-2 overflow-y-auto pr-1">
                  {isLoadingGmail ? (
                    Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="h-16 animate-pulse rounded-lg bg-[#0B111E]" />
                    ))
                  ) : gmailMessages.length === 0 ? (
                    <p className="py-10 text-center text-xs text-slate-400">
                      No Gmail messages matched your query.
                    </p>
                  ) : (
                    gmailMessages.map((msg) => (
                      <button
                        key={msg.id}
                        type="button"
                        onClick={() => handleSelectEmail(msg)}
                        className={`w-full rounded-lg border p-3 text-left transition-colors ${
                          selectedEmail?.id === msg.id
                            ? 'border-cyan-500/50 bg-[#162033]'
                            : 'border-[#1F2A3E] bg-[#0B111E] hover:border-[#2D3C56]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`truncate text-xs ${msg.unread ? 'font-semibold text-white' : 'text-slate-300'}`}>
                            {msg.from}
                          </span>
                          {msg.unread && <span className="text-[11px] font-medium text-cyan-400">Unread</span>}
                        </div>
                        <p className="mt-1 truncate text-xs font-medium text-slate-200">{msg.subject}</p>
                        <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{msg.snippet}</p>
                      </button>
                    ))
                  )}
                </div>
              </section>

              {/* Reader & Habit-Aware AI Composer */}
              <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-7 space-y-4">
                {selectedEmail && (
                  <div className="rounded-lg border border-[#1F2A3E] bg-[#0B111E] p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-white">{selectedEmail.subject}</h3>
                      <span className="shrink-0 font-mono text-[11px] text-slate-400">{selectedEmail.date.slice(0, 16)}</span>
                    </div>
                    <p className="text-xs text-slate-400">From: {selectedEmail.from}</p>
                    <p className="max-h-40 overflow-y-auto whitespace-pre-wrap text-xs leading-relaxed text-slate-300">
                      {selectedEmail.body}
                    </p>
                  </div>
                )}

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-semibold text-white">
                      {selectedEmail ? 'Reply with MOE' : 'Compose New Email'}
                    </h3>
                    <select
                      value={emailTone}
                      onChange={(e) => setEmailTone(e.target.value)}
                      className="rounded-lg border border-[#24324B] bg-[#0B111E] px-2.5 py-1.5 text-xs text-slate-200 outline-none"
                    >
                      <option value="professional">Professional</option>
                      <option value="warm-executive">Warm Executive</option>
                      <option value="concise">Brief &amp; Direct</option>
                      <option value="british-formal">Polished British</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="email"
                      value={emailTo}
                      onChange={(e) => setEmailTo(e.target.value)}
                      placeholder="Recipient email"
                      className="rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
                    />
                    <input
                      type="text"
                      value={emailSubject}
                      onChange={(e) => setEmailSubject(e.target.value)}
                      placeholder="Email subject"
                      className="rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
                    />
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={emailGoal}
                      onChange={(e) => setEmailGoal(e.target.value)}
                      placeholder="Tell MOE what to say (uses your learned style & Vault notes)..."
                      className="flex-1 rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleDraftWithAi('email')}
                      disabled={isDraftingEmail}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B273D] px-3.5 py-2 text-xs font-semibold text-cyan-300 hover:bg-[#243452] disabled:opacity-50 whitespace-nowrap"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {isDraftingEmail ? 'Drafting...' : 'Draft with MOE'}
                    </button>
                  </div>

                  <textarea
                    rows={7}
                    value={emailBody}
                    onChange={(e) => setEmailBody(e.target.value)}
                    placeholder="Write or refine your email message..."
                    className="w-full resize-none rounded-lg border border-[#24324B] bg-[#0B111E] p-3.5 text-sm leading-relaxed text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
                  />

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleTriggerSendEmail}
                      className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 whitespace-nowrap"
                    >
                      <Send className="h-4 w-4" />
                      Review &amp; Send Email
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}
        </>
      )}

      {activeTab === 'whatsapp' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">
                Habit-Aware WhatsApp Drafter
              </h2>
              <select
                value={waTone}
                onChange={(e) => setWaTone(e.target.value)}
                className="rounded-lg border border-[#24324B] bg-[#0B111E] px-2.5 py-1.5 text-xs text-slate-200 outline-none"
              >
                <option value="concise">Concise &amp; Natural</option>
                <option value="friendly">Warm &amp; Friendly</option>
                <option value="professional">Business Professional</option>
                <option value="followup">Polite Follow-Up</option>
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={waRecipientName}
                onChange={(e) => setWaRecipientName(e.target.value)}
                placeholder="Customer or contact name"
                className="rounded-lg border border-[#24324B] bg-[#0B111E] px-3.5 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
              />
              <input
                type="tel"
                value={waPhone}
                onChange={(e) => setWaPhone(e.target.value)}
                placeholder="WhatsApp number with country code"
                className="rounded-lg border border-[#24324B] bg-[#0B111E] px-3.5 py-2 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
              />
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={waGoal}
                onChange={(e) => setWaGoal(e.target.value)}
                placeholder="What should MOE write? (e.g. Confirm 5 boxes ready for 4 PM pickup)"
                className="flex-1 rounded-lg border border-[#24324B] bg-[#0B111E] px-3.5 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
              />
              <button
                type="button"
                onClick={() => handleDraftWithAi('whatsapp')}
                disabled={isDraftingWa}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B273D] px-4 py-2 text-xs font-semibold text-cyan-300 hover:bg-[#243452] disabled:opacity-50 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {isDraftingWa ? 'Drafting...' : 'Draft'}
              </button>
            </div>

            <textarea
              rows={6}
              value={waBody}
              onChange={(e) => setWaBody(e.target.value)}
              placeholder="Your WhatsApp message will appear here..."
              className="w-full resize-none rounded-lg border border-[#24324B] bg-[#0B111E] p-3.5 text-sm leading-relaxed text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={async () => {
                  if (!waBody.trim()) return;
                  await navigator.clipboard.writeText(waBody);
                  setCopiedWa(true);
                  setTimeout(() => setCopiedWa(false), 1800);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324B] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/50"
              >
                <Copy className="h-3.5 w-3.5" />
                {copiedWa ? 'Copied' : 'Copy Text'}
              </button>
              <a
                href={buildWhatsAppLink(waPhone, waBody)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap"
              >
                <MessageSquare className="h-4 w-4" />
                Open in WhatsApp
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </section>

          <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-5 space-y-4">
            <h3 className="font-display text-base font-semibold text-white">
              Quick Fill from CRM &amp; Templates
            </h3>
            {contacts.filter((c) => c.stage !== 'blocked' && c.whatsappPhone).length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs text-slate-400">CRM Contacts</p>
                <div className="max-h-36 space-y-1.5 overflow-y-auto">
                  {contacts
                    .filter((c) => c.stage !== 'blocked' && c.whatsappPhone)
                    .map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setWaRecipientName(c.name);
                          setWaPhone(c.whatsappPhone);
                        }}
                        className="flex w-full items-center justify-between rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3 py-2 text-left text-xs hover:border-cyan-500/40"
                      >
                        <span className="font-medium text-slate-200">{c.name}</span>
                        <span className="font-mono text-slate-400">{c.whatsappPhone}</span>
                      </button>
                    ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs text-slate-400">WhatsApp Templates</p>
              {templates
                .filter((t) => t.channel === 'whatsapp')
                .map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setWaBody(tpl.body)}
                    className="w-full rounded-lg border border-[#1F2A3E] bg-[#0B111E] p-3 text-left hover:border-cyan-500/40"
                  >
                    <p className="text-xs font-semibold text-slate-100">{tpl.name}</p>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-400">{tpl.body}</p>
                  </button>
                ))}
            </div>
          </section>
        </div>
      )}

      {activeTab === 'templates' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-5 space-y-3">
            <h2 className="font-display text-lg font-semibold text-white">Add Reusable Template</h2>
            <input
              type="text"
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              placeholder="Template name (e.g. Wholesale Price List Reply)"
              className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3.5 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
            />
            <select
              value={tplChannel}
              onChange={(e) => setTplChannel(e.target.value as 'whatsapp' | 'email')}
              className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-200 outline-none"
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="email">Email</option>
            </select>
            <textarea
              rows={4}
              value={tplBody}
              onChange={(e) => setTplBody(e.target.value)}
              placeholder="Write reusable reply copy..."
              className="w-full resize-none rounded-lg border border-[#24324B] bg-[#0B111E] p-3 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
            />
            <button
              type="button"
              onClick={handleAddTemplate}
              disabled={!tplName.trim() || !tplBody.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Save Template
            </button>
          </section>

          <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-7 space-y-3">
            <h2 className="font-display text-lg font-semibold text-white">Saved Business Templates</h2>
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="flex items-start justify-between gap-4 rounded-lg border border-[#1F2A3E] bg-[#0B111E] p-4"
              >
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <span>{tpl.name}</span>
                    <span className="text-xs font-normal text-slate-400">· {tpl.channel === 'whatsapp' ? 'WhatsApp' : 'Email'}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">{tpl.body}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteTemplate(tpl.id)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-red-400"
                  title="Delete template"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </section>
        </div>
      )}
    </div>
  );
}
