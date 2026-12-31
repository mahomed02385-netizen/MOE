import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  ContactRound,
  ExternalLink,
  FileText,
  Mail,
  MessageSquare,
  Pencil,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { CrmContact, CrmStage, VaultFolder, VaultNote } from '../types';
import {
  buildSmsLink,
  buildTelLink,
  buildWhatsAppLink,
  createId,
  formatCurrency,
  parseVCardContacts,
} from '../services/localVault';

interface ImportedContactInput {
  name: string;
  company: string;
  whatsappPhone: string;
  email: string;
  notes: string;
}

interface CrmProps {
  contacts: CrmContact[];
  currency: string;
  googleConnected: boolean;
  isSyncingGoogleContacts: boolean;
  onSyncGoogleContacts: () => Promise<void>;
  onConnectGoogle: () => void;
  onImportContactsBulk: (items: ImportedContactInput[], sourceLabel: string) => void;
  onAddContact: (contact: Omit<CrmContact, 'id' | 'createdAt'>, syncToGoogle?: boolean) => void;
  onUpdateContact: (id: string, patch: Partial<CrmContact>) => void;
  onEditContact: (contact: CrmContact, patch: Partial<CrmContact>, syncToGoogle?: boolean) => void;
  onDeleteContact: (id: string) => void;
}

const STAGE_COLORS: Record<CrmStage, string> = {
  lead: 'text-cyan-400',
  active: 'text-emerald-400',
  vip: 'text-amber-400',
  followup: 'text-indigo-300',
  blocked: 'text-red-400',
};

export function CrmView({
  contacts,
  currency,
  googleConnected,
  isSyncingGoogleContacts,
  onSyncGoogleContacts,
  onConnectGoogle,
  onImportContactsBulk,
  onAddContact,
  onUpdateContact,
  onEditContact,
  onDeleteContact,
}: CrmProps) {
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [stage, setStage] = useState<CrmStage>('lead');
  const [nextFollowUpAt, setNextFollowUpAt] = useState('');
  const [notes, setNotes] = useState('');
  const [syncNewToGoogle, setSyncNewToGoogle] = useState(true);
  const [stageFilter, setStageFilter] = useState<'all' | CrmStage>('all');
  const [search, setSearch] = useState('');
  const [quickDialNumber, setQuickDialNumber] = useState('');
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    company: string;
    whatsappPhone: string;
    email: string;
    stage: CrmStage;
    nextFollowUpAt: string;
    notes: string;
  }>({
    name: '',
    company: '',
    whatsappPhone: '',
    email: '',
    stage: 'active',
    nextFollowUpAt: '',
    notes: '',
  });
  const vcfInputRef = useRef<HTMLInputElement | null>(null);

  const supportsContactPicker =
    typeof navigator !== 'undefined' && 'contacts' in navigator && 'ContactsManager' in window;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (stageFilter !== 'all' && c.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q) ||
        c.whatsappPhone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    });
  }, [contacts, search, stageFilter]);

  const handleAdd = () => {
    if (!name.trim()) return;
    onAddContact(
      {
        name: name.trim(),
        company: company.trim(),
        whatsappPhone: phone.trim(),
        email: email.trim(),
        stage,
        nextFollowUpAt,
        notes: notes.trim(),
        lastOrderTotal: 0,
      },
      googleConnected && syncNewToGoogle
    );
    setName('');
    setCompany('');
    setPhone('');
    setEmail('');
    setNextFollowUpAt('');
    setNotes('');
  };

  const startEditing = (contact: CrmContact) => {
    setEditingId(contact.id);
    setEditDraft({
      name: contact.name,
      company: contact.company,
      whatsappPhone: contact.whatsappPhone,
      email: contact.email,
      stage: contact.stage,
      nextFollowUpAt: contact.nextFollowUpAt,
      notes: contact.notes,
    });
  };

  const handleSaveEdit = (contact: CrmContact, syncToGoogle: boolean) => {
    if (!editDraft.name.trim()) return;
    onEditContact(
      contact,
      {
        name: editDraft.name.trim(),
        company: editDraft.company.trim(),
        whatsappPhone: editDraft.whatsappPhone.trim(),
        email: editDraft.email.trim(),
        stage: editDraft.stage,
        nextFollowUpAt: editDraft.nextFollowUpAt,
        notes: editDraft.notes.trim(),
      },
      syncToGoogle
    );
    setEditingId(null);
  };

  const handleVcfImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const text = await file.text();
      const parsed = parseVCardContacts(text);
      if (parsed.length === 0) {
        setImportFeedback('No valid contacts found in that .vcf file.');
        return;
      }
      onImportContactsBulk(parsed, 'iPhone vCard (.vcf)');
      setImportFeedback(`Processed ${parsed.length} contact(s) from ${file.name}.`);
    } catch {
      setImportFeedback('Could not read the .vcf file. Please export a standard vCard from iPhone Contacts.');
    }
  };

  const handleDevicePicker = async () => {
    try {
      const contactsApi = (navigator as unknown as {
        contacts?: {
          select: (
            props: string[],
            opts?: { multiple?: boolean }
          ) => Promise<Array<{ name?: string[]; tel?: string[]; email?: string[] }>>;
        };
      }).contacts;
      if (!contactsApi) return;
      const picked = await contactsApi.select(['name', 'tel', 'email'], { multiple: true });
      const mapped: ImportedContactInput[] = picked
        .map((p) => ({
          name: p.name?.[0] || p.tel?.[0] || p.email?.[0] || '',
          company: '',
          whatsappPhone: p.tel?.[0] || '',
          email: p.email?.[0] || '',
          notes: 'Imported via Device Contact Picker',
        }))
        .filter((c) => c.name);
      if (mapped.length > 0) {
        onImportContactsBulk(mapped, 'Device Contacts');
        setImportFeedback(`Imported ${mapped.length} contact(s) from device phone book.`);
      }
    } catch {
      setImportFeedback('Contact picker cancelled or unavailable on this browser.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Phone Book Sync & Quick Dialer Bar */}
      <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-5 space-y-4">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              Phone Book &amp; Outbound Dialer
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Sync Google Contacts or import your iPhone Contacts (.vcf) locally so MOE can identify callers and dial out by voice (e.g. “MOE, call Alex”).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {googleConnected ? (
              <button
                type="button"
                onClick={onSyncGoogleContacts}
                disabled={isSyncingGoogleContacts}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60 whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncingGoogleContacts ? 'animate-spin' : ''}`} />
                {isSyncingGoogleContacts ? 'Syncing Google Contacts...' : 'Sync Google Contacts'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onConnectGoogle}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 whitespace-nowrap"
              >
                <ContactRound className="h-3.5 w-3.5" />
                Connect Google Contacts
              </button>
            )}

            <input
              ref={vcfInputRef}
              type="file"
              accept=".vcf,text/vcard,text/x-vcard"
              onChange={handleVcfImport}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => vcfInputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#2D3C56] bg-[#0B111E] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/50 hover:text-white whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5 text-cyan-400" />
              Import iPhone (.vcf)
            </button>

            {supportsContactPicker && (
              <button
                type="button"
                onClick={handleDevicePicker}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#2D3C56] bg-[#0B111E] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-cyan-500/50 hover:text-white whitespace-nowrap"
              >
                <Users className="h-3.5 w-3.5 text-cyan-400" />
                Pick from Device
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center border-t border-[#1F2A3E] pt-3.5">
          <div className="relative flex-1">
            <PhoneCall className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="tel"
              value={quickDialNumber}
              onChange={(e) => setQuickDialNumber(e.target.value)}
              placeholder="Quick dial any number (e.g. +44 7700 900123)..."
              className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] py-2 pl-9 pr-3 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={quickDialNumber.trim() ? buildTelLink(quickDialNumber) : undefined}
              aria-disabled={!quickDialNumber.trim()}
              onClick={(e) => {
                if (!quickDialNumber.trim()) e.preventDefault();
              }}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap ${
                quickDialNumber.trim()
                  ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                  : 'bg-[#162033] text-slate-500 cursor-not-allowed'
              }`}
            >
              <PhoneCall className="h-3.5 w-3.5" />
              Call Now
            </a>
            <a
              href={quickDialNumber.trim() ? buildSmsLink(quickDialNumber) : undefined}
              aria-disabled={!quickDialNumber.trim()}
              onClick={(e) => {
                if (!quickDialNumber.trim()) e.preventDefault();
              }}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap ${
                quickDialNumber.trim()
                  ? 'border-[#24324B] bg-[#0B111E] text-slate-200 hover:border-cyan-500/40'
                  : 'border-[#1F2A3E] bg-[#0B111E] text-slate-600 cursor-not-allowed'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              SMS
            </a>
            <a
              href={quickDialNumber.trim() ? buildWhatsAppLink(quickDialNumber, '') : undefined}
              target="_blank"
              rel="noreferrer"
              aria-disabled={!quickDialNumber.trim()}
              onClick={(e) => {
                if (!quickDialNumber.trim()) e.preventDefault();
              }}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap ${
                quickDialNumber.trim()
                  ? 'border-[#24324B] bg-[#0B111E] text-emerald-300 hover:border-emerald-500/40'
                  : 'border-[#1F2A3E] bg-[#0B111E] text-slate-600 cursor-not-allowed'
              }`}
            >
              WhatsApp
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>

        <p className="text-[11px] text-slate-500">
          iPhone tip: Open <span className="text-slate-300">Contacts → Lists → Long-press All Contacts → Export</span> to save a <code className="font-mono text-cyan-400">.vcf</code> file, then tap <span className="text-slate-300">Import iPhone (.vcf)</span> above. All contacts stay strictly on your device.
        </p>

        {importFeedback && (
          <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2 text-xs text-cyan-200">
            {importFeedback}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-4 space-y-3">
          <h2 className="font-display text-lg font-semibold text-white">Add Client or Contact</h2>
          <p className="text-xs text-slate-400">
            Saved numbers are automatically recognized by MOE’s Unknown Caller Screener and Voice Dialer.
          </p>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full name"
            className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
          />
          <input
            type="text"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Company / clothing brand / supplier"
            className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
          />
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone / WhatsApp number"
            className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as CrmStage)}
              className="rounded-lg border border-[#24324B] bg-[#0B111E] px-2.5 py-2 text-xs text-slate-200 outline-none"
            >
              <option value="lead">Lead</option>
              <option value="active">Active Client</option>
              <option value="vip">VIP Account</option>
              <option value="followup">Needs Follow-Up</option>
              <option value="blocked">Blocked Number</option>
            </select>
            <input
              type="date"
              value={nextFollowUpAt}
              onChange={(e) => setNextFollowUpAt(e.target.value)}
              className="rounded-lg border border-[#24324B] bg-[#0B111E] px-2.5 py-2 font-mono text-xs text-slate-200 outline-none"
            />
          </div>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Account notes, GSM preferences, pricing terms..."
            className="w-full resize-none rounded-lg border border-[#24324B] bg-[#0B111E] p-3 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
          />
          {googleConnected && (
            <label className="flex items-center justify-between gap-2 rounded-lg border border-[#1F2A3E] bg-[#0B111E] px-3 py-2 text-xs text-slate-300 cursor-pointer">
              <span className="inline-flex items-center gap-1.5">
                <Cloud className="h-3.5 w-3.5 text-cyan-400" />
                Also save to Google &amp; iPhone Contacts
              </span>
              <input
                type="checkbox"
                checked={syncNewToGoogle}
                onChange={(e) => setSyncNewToGoogle(e.target.checked)}
                className="h-4 w-4 accent-cyan-500"
              />
            </label>
          )}
          <button
            type="button"
            onClick={handleAdd}
            disabled={!name.trim()}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {googleConnected && syncNewToGoogle ? 'Save & Sync to Google/iPhone' : 'Save Contact Locally'}
          </button>
        </section>

        <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2A3E] pb-4">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search ${contacts.length} phone book & CRM contacts...`}
                className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] py-2 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#0B111E] p-1">
              {(['all', 'vip', 'active', 'lead', 'followup', 'blocked'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStageFilter(s)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize ${
                    stageFilter === s ? 'bg-[#1B273D] text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {s === 'followup' ? 'Follow-Up' : s}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#24324B] py-12 text-center px-4">
              <Users className="mx-auto h-7 w-7 text-slate-600" />
              <p className="mt-2 text-sm font-medium text-slate-200">No contacts found</p>
              <p className="mt-1 text-xs text-slate-400">
                Sync Google Contacts, import your iPhone .vcf phone book above, or add a client on the left.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#1F2A3E] rounded-lg border border-[#1F2A3E] bg-[#0B111E]">
              {filtered.map((contact) => {
                const isEditing = editingId === contact.id;
                return (
                  <div key={contact.id} className="p-4 space-y-3">
                    {isEditing ? (
                      <div className="space-y-3 rounded-lg border border-cyan-500/30 bg-[#111827] p-4">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-cyan-300">
                            Edit Contact — {contact.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded p-1 text-slate-400 hover:text-white"
                            aria-label="Cancel edit"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          <input
                            type="text"
                            value={editDraft.name}
                            onChange={(e) => setEditDraft((d) => ({ ...d, name: e.target.value }))}
                            placeholder="Full name"
                            className="rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 outline-none focus:border-cyan-500"
                          />
                          <input
                            type="text"
                            value={editDraft.company}
                            onChange={(e) => setEditDraft((d) => ({ ...d, company: e.target.value }))}
                            placeholder="Company / brand / supplier"
                            className="rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 outline-none focus:border-cyan-500"
                          />
                          <input
                            type="tel"
                            value={editDraft.whatsappPhone}
                            onChange={(e) => setEditDraft((d) => ({ ...d, whatsappPhone: e.target.value }))}
                            placeholder="Phone / WhatsApp number"
                            className="rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-cyan-500"
                          />
                          <input
                            type="email"
                            value={editDraft.email}
                            onChange={(e) => setEditDraft((d) => ({ ...d, email: e.target.value }))}
                            placeholder="Email address"
                            className="rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 outline-none focus:border-cyan-500"
                          />
                          <select
                            value={editDraft.stage}
                            onChange={(e) => setEditDraft((d) => ({ ...d, stage: e.target.value as CrmStage }))}
                            className="rounded-lg border border-[#24324B] bg-[#0B111E] px-2.5 py-2 text-xs text-slate-200 outline-none"
                          >
                            <option value="lead">Lead</option>
                            <option value="active">Active Client</option>
                            <option value="vip">VIP Account</option>
                            <option value="followup">Needs Follow-Up</option>
                            <option value="blocked">Blocked Number</option>
                          </select>
                          <input
                            type="date"
                            value={editDraft.nextFollowUpAt}
                            onChange={(e) => setEditDraft((d) => ({ ...d, nextFollowUpAt: e.target.value }))}
                            className="rounded-lg border border-[#24324B] bg-[#0B111E] px-2.5 py-2 font-mono text-xs text-slate-200 outline-none"
                          />
                        </div>
                        <textarea
                          rows={2}
                          value={editDraft.notes}
                          onChange={(e) => setEditDraft((d) => ({ ...d, notes: e.target.value }))}
                          placeholder="Notes..."
                          className="w-full resize-none rounded-lg border border-[#24324B] bg-[#0B111E] p-2.5 text-xs text-slate-100 outline-none focus:border-cyan-500"
                        />
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="rounded-lg border border-[#24324B] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(contact, false)}
                            disabled={!editDraft.name.trim()}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2D3C56] bg-[#162033] px-3 py-1.5 text-xs font-medium text-slate-100 hover:border-cyan-500/40 disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            Save Locally
                          </button>
                          {googleConnected && (
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(contact, true)}
                              disabled={!editDraft.name.trim()}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
                            >
                              <Cloud className="h-3.5 w-3.5" />
                              Save &amp; Sync to Google/iPhone
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-white">
                            <span>{contact.name}</span>
                            {contact.company && <span className="font-normal text-slate-400">· {contact.company}</span>}
                            {contact.googleResourceName && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-normal text-cyan-400/90">
                                <Cloud className="h-3 w-3" />
                                Google synced
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                            <span className={`capitalize font-medium ${STAGE_COLORS[contact.stage]}`}>
                              {contact.stage === 'followup' ? 'Needs follow-up' : contact.stage}
                            </span>
                            {contact.whatsappPhone && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-slate-300">{contact.whatsappPhone}</span>
                              </>
                            )}
                            {contact.email && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{contact.email}</span>
                              </>
                            )}
                            {contact.nextFollowUpAt && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-amber-300">
                                  Follow-up {contact.nextFollowUpAt}
                                </span>
                              </>
                            )}
                            {contact.lastOrderTotal > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums text-cyan-300">
                                  Last order {formatCurrency(contact.lastOrderTotal, currency)}
                                </span>
                              </>
                            )}
                          </div>
                          {contact.notes && <p className="mt-1.5 text-xs text-slate-400">{contact.notes}</p>}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            value={contact.stage}
                            onChange={(e) => onUpdateContact(contact.id, { stage: e.target.value as CrmStage })}
                            aria-label="Contact stage"
                            className="min-h-[34px] rounded-lg border border-[#24324B] bg-[#111827] px-2 py-1 text-xs text-slate-200 outline-none"
                          >
                            <option value="lead">Lead</option>
                            <option value="active">Active</option>
                            <option value="vip">VIP</option>
                            <option value="followup">Follow-Up</option>
                            <option value="blocked">Blocked</option>
                          </select>

                          {contact.whatsappPhone && contact.stage !== 'blocked' && (
                            <>
                              <a
                                href={buildTelLink(contact.whatsappPhone)}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25 whitespace-nowrap"
                                title={`Call ${contact.name}`}
                              >
                                <PhoneCall className="h-3 w-3" />
                                Call
                              </a>
                              <a
                                href={buildSmsLink(contact.whatsappPhone)}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#24324B] px-2.5 py-1 text-xs text-slate-200 hover:border-cyan-500/40 hover:text-cyan-300 whitespace-nowrap"
                                title={`Text ${contact.name}`}
                              >
                                <MessageSquare className="h-3 w-3" />
                                SMS
                              </a>
                              <a
                                href={buildWhatsAppLink(contact.whatsappPhone, `Hi ${contact.name}, `)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#24324B] px-2.5 py-1 text-xs text-emerald-300 hover:border-emerald-500/40 whitespace-nowrap"
                              >
                                WhatsApp
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </>
                          )}

                          {contact.email && (
                            <a
                              href={`mailto:${contact.email}`}
                              className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-[#24324B] px-2 text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300"
                              title="Email contact"
                            >
                              <Mail className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => startEditing(contact)}
                            className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-[#24324B] px-2 text-slate-300 hover:border-cyan-500/40 hover:text-cyan-300"
                            title="Edit contact"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteContact(contact.id)}
                            className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-[#24324B] px-2 text-slate-400 hover:border-red-500/40 hover:text-red-400"
                            title="Delete contact"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

interface VaultProps {
  notes: VaultNote[];
  onAddNote: (note: VaultNote) => void;
  onUpdateNote: (id: string, patch: Partial<VaultNote>) => void;
  onDeleteNote: (id: string) => void;
}

export function KnowledgeVaultView({ notes, onAddNote, onUpdateNote, onDeleteNote }: VaultProps) {
  const [selectedId, setSelectedId] = useState<string | null>(notes[0]?.id ?? null);
  const [folderFilter, setFolderFilter] = useState<'all' | VaultFolder>('all');
  const [search, setSearch] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newFolder, setNewFolder] = useState<VaultFolder>('Pricing');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter((n) => {
      if (folderFilter !== 'all' && n.folder !== folderFilter) return false;
      if (!q) return true;
      return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
    });
  }, [folderFilter, notes, search]);

  const activeNote = notes.find((n) => n.id === selectedId) ?? filtered[0] ?? null;

  const handleCreate = () => {
    if (!newTitle.trim()) return;
    const note: VaultNote = {
      id: createId('note'),
      title: newTitle.trim(),
      folder: newFolder,
      content: '',
      updatedAt: new Date().toISOString(),
    };
    onAddNote(note);
    setSelectedId(note.id);
    setNewTitle('');
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-5 lg:col-span-4 space-y-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-white">Private Knowledge Vault</h2>
          <p className="mt-1 text-xs text-slate-400">
            Store price lists, SOPs, and private notes locally. MOE references them when drafting replies or answering questions.
          </p>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreate();
            }}
            placeholder="New note title..."
            className="flex-1 rounded-lg border border-[#24324B] bg-[#0B111E] px-3 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
          />
          <select
            value={newFolder}
            onChange={(e) => setNewFolder(e.target.value as VaultFolder)}
            className="rounded-lg border border-[#24324B] bg-[#0B111E] px-2 py-2 text-xs text-slate-200 outline-none"
          >
            <option value="Pricing">Pricing</option>
            <option value="SOP">SOP</option>
            <option value="Clients">Clients</option>
            <option value="Personal">Personal</option>
          </select>
          <button
            type="button"
            onClick={handleCreate}
            disabled={!newTitle.trim()}
            className="rounded-lg bg-cyan-500 px-3 py-2 text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            aria-label="Create note"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search vault notes..."
              className="w-full rounded-lg border border-[#24324B] bg-[#0B111E] py-2 pl-8 pr-3 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
            />
          </div>
          <div className="flex flex-wrap gap-1 rounded-lg bg-[#0B111E] p-1">
            {(['all', 'Pricing', 'SOP', 'Clients', 'Personal'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFolderFilter(f)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  folderFilter === f ? 'bg-[#1B273D] text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {f === 'all' ? 'All' : f}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-[420px] space-y-1.5 overflow-y-auto">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No notes yet.</p>
          ) : (
            filtered.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => setSelectedId(n.id)}
                className={`w-full rounded-lg border p-3 text-left transition-colors ${
                  activeNote?.id === n.id
                    ? 'border-cyan-500/50 bg-[#162033]'
                    : 'border-[#1F2A3E] bg-[#0B111E] hover:border-[#2D3C56]'
                }`}
              >
                <p className="truncate text-xs font-semibold text-white">{n.title}</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {n.folder} · Updated {new Date(n.updatedAt).toLocaleDateString()}
                </p>
              </button>
            ))
          )}
        </div>
      </section>

      <section className="rounded-xl border border-[#1F2A3E] bg-[#111827] p-6 lg:col-span-8">
        {!activeNote ? (
          <div className="flex h-full min-h-[360px] flex-col items-center justify-center text-center">
            <FileText className="h-8 w-8 text-slate-600" />
            <p className="mt-2 text-sm font-medium text-slate-200">Select or create a private vault note</p>
            <p className="mt-1 max-w-sm text-xs text-slate-400">
              Add your product pricing sheet, delivery policies, or business SOPs so MOE quotes accurately automatically.
            </p>
          </div>
        ) : (
          <div className="flex h-full flex-col space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1F2A3E] pb-4">
              <input
                type="text"
                value={activeNote.title}
                onChange={(e) =>
                  onUpdateNote(activeNote.id, { title: e.target.value, updatedAt: new Date().toISOString() })
                }
                className="flex-1 bg-transparent font-display text-xl font-semibold text-white outline-none"
              />
              <div className="flex items-center gap-2">
                <select
                  value={activeNote.folder}
                  onChange={(e) =>
                    onUpdateNote(activeNote.id, {
                      folder: e.target.value as VaultFolder,
                      updatedAt: new Date().toISOString(),
                    })
                  }
                  className="rounded-lg border border-[#24324B] bg-[#0B111E] px-2.5 py-1.5 text-xs text-slate-200 outline-none"
                >
                  <option value="Pricing">Pricing</option>
                  <option value="SOP">SOP</option>
                  <option value="Clients">Clients</option>
                  <option value="Personal">Personal</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteNote(activeNote.id);
                    setSelectedId(null);
                  }}
                  className="rounded-lg border border-[#24324B] p-2 text-slate-400 hover:border-red-500/40 hover:text-red-400"
                  title="Delete note"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            <textarea
              rows={16}
              value={activeNote.content}
              onChange={(e) =>
                onUpdateNote(activeNote.id, { content: e.target.value, updatedAt: new Date().toISOString() })
              }
              placeholder="Write business pricing, supplier info, SOPs, or personal notes here..."
              className="flex-1 resize-none rounded-lg border border-[#1F2A3E] bg-[#0B111E] p-4 font-sans text-sm leading-relaxed text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-500"
            />
          </div>
        )}
      </section>
    </div>
  );
}
