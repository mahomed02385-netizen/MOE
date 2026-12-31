import { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  ExternalLink,
  MessageSquare,
  PhoneCall,
  PhoneIncoming,
  Send,
  ShoppingBag,
  Trash2,
  UserPlus,
  Volume2,
} from 'lucide-react';
import type {
  AssistantSettings,
  CrmContact,
  ScreenedInteraction,
  ScreeningRecommendation,
} from '../types';
import { buildTelLink, buildWhatsAppLink, createId, findContactByPhone } from '../services/localVault';

interface Props {
  screened: ScreenedInteraction[];
  contacts: CrmContact[];
  settings: AssistantSettings;
  habitsText: string;
  onAddScreened: (item: ScreenedInteraction, announceSpoken?: string) => void;
  onUpdateScreened: (id: string, patch: Partial<ScreenedInteraction>) => void;
  onDeleteScreened: (id: string) => void;
  onSaveContact: (contact: Omit<CrmContact, 'id' | 'createdAt'>) => void;
  onPromoteToOrder: (item: ScreenedInteraction) => void;
  onStartLiveCallScreen: (phoneNumber: string) => void;
  onSpeakText: (text: string) => void;
  onLogSignal: (eventType: string, summary: string) => void;
}

const RECOMMENDATION_META: Record<
  ScreeningRecommendation,
  { label: string; colorClass: string }
> = {
  answer_now: { label: 'Recommended: Answer Now', colorClass: 'text-emerald-400' },
  callback_later: { label: 'Recommended: Call Back Later', colorClass: 'text-amber-400' },
  ignore_spam: { label: 'Recommended: Ignore / Block', colorClass: 'text-red-400' },
};

export function UnknownScreenerView({
  screened,
  contacts,
  settings,
  habitsText,
  onAddScreened,
  onUpdateScreened,
  onDeleteScreened,
  onSaveContact,
  onPromoteToOrder,
  onStartLiveCallScreen,
  onSpeakText,
  onLogSignal,
}: Props) {
  const [phoneInput, setPhoneInput] = useState('');
  const [channel, setChannel] = useState<'whatsapp' | 'voice_call' | 'sms'>('whatsapp');
  const [messageInput, setMessageInput] = useState('');
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'pending' | 'answer_now' | 'blocked'>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const matchedContact = useMemo(
    () => (phoneInput.trim() ? findContactByPhone(contacts, phoneInput) : undefined),
    [contacts, phoneInput]
  );

  const filteredList = useMemo(() => {
    return screened.filter((item) => {
      if (filter === 'pending') return item.status === 'awaiting_identity' || item.status === 'screened_ready';
      if (filter === 'answer_now') return item.recommendation === 'answer_now';
      if (filter === 'blocked') return item.status === 'blocked' || item.recommendation === 'ignore_spam';
      return true;
    });
  }, [filter, screened]);

  const handleScreenMessage = async () => {
    const phone = phoneInput.trim();
    if (!phone) {
      setError('Enter the incoming phone or WhatsApp number to check.');
      return;
    }
    setError(null);
    setIsEvaluating(true);

    try {
      const initialMessages = messageInput.trim()
        ? [{ speaker: 'caller', text: messageInput.trim() }]
        : [];

      const res = await fetch('/api/screener/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phoneNumber: phone,
          channel,
          messages: initialMessages,
          ownerName: settings.ownerName,
          honorific: settings.honorific,
          businessName: settings.businessName,
          habitsText,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Screening evaluation failed.');

      const now = new Date().toISOString();
      const newEntry: ScreenedInteraction = {
        id: createId('scr'),
        channel,
        phoneNumber: phone,
        isKnownContact: Boolean(matchedContact && matchedContact.stage !== 'blocked'),
        claimedName: data.claimedName || matchedContact?.name || 'Unidentified Caller',
        claimedOrg: data.claimedOrg || matchedContact?.company || '',
        purposeSummary:
          data.purposeSummary ||
          (messageInput.trim() ? messageInput.trim() : 'Awaiting caller identification reply.'),
        isPotentialOrder: Boolean(data.isPotentialOrder),
        recommendation: (data.recommendation as ScreeningRecommendation) || 'callback_later',
        recommendationReason: data.recommendationReason || 'Awaiting confirmation of caller identity.',
        screeningQuestionDraft:
          data.screeningQuestionDraft ||
          `Good day — this is ${settings.ownerName || 'the office'}'s assistant. Might I ask who is reaching out and what this is regarding?`,
        spokenVerdict: data.spokenVerdict,
        ownerWhatsAppBrief: data.ownerWhatsAppBrief,
        conversationLog: messageInput.trim()
          ? [{ speaker: 'caller', text: messageInput.trim(), timestamp: now }]
          : [],
        status: messageInput.trim() ? 'screened_ready' : 'awaiting_identity',
        alertAcknowledged: false,
        createdAt: now,
      };

      onAddScreened(newEntry, data.spokenVerdict);
      onLogSignal('screen_unknown', `Screened ${channel} from ${phone} -> ${newEntry.recommendation}`);
      setPhoneInput('');
      setMessageInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to evaluate unknown number.');
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleAddCallerReply = async (item: ScreenedInteraction) => {
    const callerReply = (replyDrafts[item.id] || '').trim();
    if (!callerReply) return;
    setUpdatingId(item.id);
    setError(null);
    try {
      const updatedLog = [
        ...item.conversationLog,
        { speaker: 'jarvis' as const, text: item.screeningQuestionDraft, timestamp: new Date().toISOString() },
        { speaker: 'caller' as const, text: callerReply, timestamp: new Date().toISOString() },
      ];
      const res = await fetch('/api/screener/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phoneNumber: item.phoneNumber,
          channel: item.channel,
          messages: updatedLog.map((t) => ({ speaker: t.speaker, text: t.text })),
          ownerName: settings.ownerName,
          honorific: settings.honorific,
          businessName: settings.businessName,
          habitsText,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to evaluate reply.');

      onUpdateScreened(item.id, {
        claimedName: data.claimedName || item.claimedName,
        claimedOrg: data.claimedOrg || item.claimedOrg,
        purposeSummary: data.purposeSummary || callerReply,
        isPotentialOrder: Boolean(data.isPotentialOrder),
        recommendation: (data.recommendation as ScreeningRecommendation) || item.recommendation,
        recommendationReason: data.recommendationReason || item.recommendationReason,
        screeningQuestionDraft: data.screeningQuestionDraft || item.screeningQuestionDraft,
        spokenVerdict: data.spokenVerdict || item.spokenVerdict,
        ownerWhatsAppBrief: data.ownerWhatsAppBrief || item.ownerWhatsAppBrief,
        conversationLog: updatedLog,
        status: 'screened_ready',
        alertAcknowledged: false,
      });

      if (settings.spokenAlertsEnabled && data.spokenVerdict) {
        onSpeakText(data.spokenVerdict);
      }
      setReplyDrafts((prev) => ({ ...prev, [item.id]: '' }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze reply.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSaveToCrm = (item: ScreenedInteraction) => {
    onSaveContact({
      name: item.claimedName || item.phoneNumber,
      company: item.claimedOrg || '',
      whatsappPhone: item.phoneNumber,
      email: '',
      stage: item.isPotentialOrder ? 'lead' : 'active',
      nextFollowUpAt: '',
      notes: `Screened via ${item.channel}: ${item.purposeSummary}`,
      lastOrderTotal: 0,
    });
    onUpdateScreened(item.id, { status: 'saved_to_crm', alertAcknowledged: true });
    onLogSignal('screener_decision', `Saved screened caller (${item.purposeSummary}) to CRM`);
  };

  const handleBlockNumber = (item: ScreenedInteraction) => {
    onSaveContact({
      name: item.claimedName || `Blocked ${item.phoneNumber}`,
      company: item.claimedOrg || '',
      whatsappPhone: item.phoneNumber,
      email: '',
      stage: 'blocked',
      nextFollowUpAt: '',
      notes: `Blocked after screening: ${item.purposeSummary}`,
      lastOrderTotal: 0,
    });
    onUpdateScreened(item.id, { status: 'blocked', recommendation: 'ignore_spam', alertAcknowledged: true });
    onLogSignal('screener_decision', `Blocked unknown number (${item.purposeSummary})`);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Intake & Live Screening Control */}
        <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold text-white">
              Screen Unknown Number
            </h2>
            <span className="text-xs text-slate-400">CRM auto-check</span>
          </div>
          <p className="mt-1.5 text-sm text-slate-400">
            Enter an unknown phone or WhatsApp number to ask who they are—either live on speakerphone via MOE voice or via a polite WhatsApp identity check.
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300">
                Incoming Number
              </label>
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+44 7700 900123 or +1 555 234 5678"
                className="mt-1.5 w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3.5 py-2.5 font-mono text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
              />
              {phoneInput.trim().length >= 6 && (
                <p className="mt-1.5 text-xs">
                  {matchedContact ? (
                    matchedContact.stage === 'blocked' ? (
                      <span className="text-red-400">
                        Blocked Number · Previously flagged as {matchedContact.name}
                      </span>
                    ) : (
                      <span className="text-emerald-400">
                        Known Contact · {matchedContact.name}
                        {matchedContact.company ? ` · ${matchedContact.company}` : ''}
                      </span>
                    )
                  ) : (
                    <span className="text-amber-400">
                      Unknown Number · Not found in your local CRM contacts
                    </span>
                  )}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">
                Channel
              </label>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5 rounded-lg bg-[#0B111E] p-1">
                {(['whatsapp', 'voice_call', 'sms'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setChannel(c)}
                    className={`rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      channel === c
                        ? 'bg-[#1B273D] text-cyan-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {c === 'whatsapp' ? 'WhatsApp' : c === 'voice_call' ? 'Voice Call' : 'SMS'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300">
                Message Received (optional)
              </label>
              <textarea
                rows={3}
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                placeholder="Paste what the unknown number sent, or leave blank to generate a polite 'Who are you?' screening reply..."
                className="mt-1.5 w-full resize-none rounded-lg border border-[#24324B] bg-[#0B111E] px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-300">
                {error}
              </div>
            )}

            <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
              <button
                type="button"
                onClick={handleScreenMessage}
                disabled={isEvaluating}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60 whitespace-nowrap"
              >
                <MessageSquare className="h-4 w-4" />
                {isEvaluating ? 'Evaluating...' : 'Screen & Draft Reply'}
              </button>
              <button
                type="button"
                onClick={() => onStartLiveCallScreen(phoneInput.trim() || 'Unknown Caller')}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm font-semibold text-amber-300 transition-colors hover:bg-amber-500/20 whitespace-nowrap"
              >
                <PhoneIncoming className="h-4 w-4" />
                Live Voice Screen
              </button>
            </div>
          </div>
        </section>

        {/* Screened Queue & "Should You Answer?" Verdicts */}
        <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1F2A3E] pb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Screened Callers &amp; Messages
              </h2>
              <p className="text-xs text-slate-400">
                {screened.length} logged · {screened.filter((s) => s.status === 'screened_ready' || s.status === 'awaiting_identity').length} awaiting decision
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-[#0B111E] p-1">
              {(
                [
                  ['all', 'All'],
                  ['pending', 'Pending'],
                  ['answer_now', 'Answer Now'],
                  ['blocked', 'Blocked'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    filter === id
                      ? 'bg-[#1B273D] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-4">
            {filteredList.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#24324B] px-6 py-12 text-center">
                <p className="text-sm font-medium text-slate-200">No screened callers yet</p>
                <p className="mt-1 text-xs text-slate-400">
                  Enter an unknown number on the left to let MOE ask who they are and tell you whether you should answer.
                </p>
              </div>
            ) : (
              filteredList.map((item) => {
                const rec = RECOMMENDATION_META[item.recommendation] || RECOMMENDATION_META.callback_later;
                const askWhatsAppUrl = buildWhatsAppLink(item.phoneNumber, item.screeningQuestionDraft);
                const notifyMeText =
                  item.ownerWhatsAppBrief ||
                  `MOE Screening Brief: ${item.claimedName} (${item.phoneNumber}) — ${item.purposeSummary}. ${rec.label}.`;
                const notifyOwnerUrl = buildWhatsAppLink(settings.alertWhatsAppNumber, notifyMeText);

                return (
                  <article
                    key={item.id}
                    className="rounded-xl border border-[#1F2A3E] bg-[#0B111E] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                          <span>{item.claimedName || 'Unidentified Caller'}</span>
                          {item.claimedOrg && (
                            <span className="font-normal text-slate-400">· {item.claimedOrg}</span>
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          <span className="font-mono tabular-nums text-slate-300">{item.phoneNumber}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.channel === 'voice_call' ? 'Voice Call' : item.channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}</span>
                          <span aria-hidden="true">·</span>
                          <span className={rec.colorClass}>{rec.label}</span>
                          {item.isPotentialOrder && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-amber-400">Potential Order</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {item.spokenVerdict && (
                          <button
                            type="button"
                            onClick={() => onSpeakText(item.spokenVerdict!)}
                            className="rounded-lg border border-[#24324B] p-2 text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300"
                            title="Play MOE spoken verdict"
                          >
                            <Volume2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteScreened(item.id)}
                          className="rounded-lg border border-[#24324B] p-2 text-slate-400 hover:border-red-500/40 hover:text-red-400"
                          title="Delete entry"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1 text-sm text-slate-200">
                      <p>{item.purposeSummary}</p>
                      <p className="text-xs text-slate-400">Why: {item.recommendationReason}</p>
                    </div>

                    <div className="rounded-lg border border-[#1F2A3E] bg-[#111827] p-3">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                        <span>MOE Identity-Check Question</span>
                        <a
                          href={askWhatsAppUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-cyan-400 hover:text-cyan-300 whitespace-nowrap"
                        >
                          Ask on WhatsApp
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                        “{item.screeningQuestionDraft}”
                      </p>
                    </div>

                    {/* Log caller's follow-up reply to update the verdict */}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={replyDrafts[item.id] || ''}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleAddCallerReply(item);
                        }}
                        placeholder="Paste their reply here so MOE updates whether you should answer..."
                        className="flex-1 rounded-lg border border-[#24324B] bg-[#111827] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddCallerReply(item)}
                        disabled={updatingId === item.id || !(replyDrafts[item.id] || '').trim()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B273D] px-3 py-2 text-xs font-medium text-cyan-300 hover:bg-[#243452] disabled:opacity-50 whitespace-nowrap"
                      >
                        <Send className="h-3.5 w-3.5" />
                        {updatingId === item.id ? 'Checking...' : 'Analyze Reply'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {item.phoneNumber && (
                        <a
                          href={buildTelLink(item.phoneNumber)}
                          onClick={() => {
                            onUpdateScreened(item.id, { status: 'answered', alertAcknowledged: true });
                            onLogSignal('screener_call_back', `Dialed back ${item.claimedName} (${item.phoneNumber})`);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                            item.recommendation === 'answer_now'
                              ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                              : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20'
                          }`}
                        >
                          <PhoneCall className="h-3.5 w-3.5" />
                          Call Back
                        </a>
                      )}
                      <a
                        href={notifyOwnerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20 whitespace-nowrap"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Notify Me via WhatsApp
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateScreened(item.id, { status: 'answered', alertAcknowledged: true });
                          onLogSignal('screener_decision', `Chose to answer ${item.claimedName} (${item.purposeSummary})`);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300 whitespace-nowrap"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Answered
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveToCrm(item)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/40 hover:text-cyan-300 whitespace-nowrap"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Save to CRM
                      </button>
                      <button
                        type="button"
                        onClick={() => onPromoteToOrder(item)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-500/40 hover:text-amber-300 whitespace-nowrap"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        Log as Order
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBlockNumber(item)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#24324B] px-3 py-1.5 text-xs font-medium text-slate-400 hover:border-red-500/40 hover:text-red-400 whitespace-nowrap"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Block
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
