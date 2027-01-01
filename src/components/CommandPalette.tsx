import { useEffect, useMemo, useState } from 'react';
import {
  Brain,
  Calendar,
  Camera,
  Cpu,
  Factory,
  FileAudio,
  FileText,
  Mail,
  Mic,
  PhoneIncoming,
  Receipt,
  Search,
  Shield,
  Shirt,
  ShoppingBag,
  Terminal,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import type { WorkspaceSection } from '../types';

interface PaletteAction {
  id: string;
  label: string;
  category: string;
  keywords: string;
  icon: typeof Terminal;
  run: () => void;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (section: WorkspaceSection) => void;
  onOpenHud: () => void;
  onOpenCameraVision: () => void;
  onStartVoice: () => void;
  onStartScreener: () => void;
  onPlayBriefing: () => void;
  onAnalyzeHabits: () => void;
}

export function CommandPalette({
  isOpen,
  onClose,
  onNavigate,
  onOpenHud,
  onOpenCameraVision,
  onStartVoice,
  onStartScreener,
  onPlayBriefing,
  onAnalyzeHabits,
}: Props) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (isOpen) setQuery('');
  }, [isOpen]);

  const actions = useMemo<PaletteAction[]>(
    () => [
      { id: 'hud', label: 'Open MOE Animated iPhone HUD', category: 'Quick Action', keywords: 'moe hud animation core sphere iphone holographic ironman', icon: Cpu, run: onOpenHud },
      { id: 'vision', label: 'MOE Camera Vision — Look at Fabric / Print / Sketch', category: 'Quick Action', keywords: 'camera vision inspect fabric swatch stitch embroidery print sketch receipt photo look', icon: Camera, run: onOpenCameraVision },
      { id: 'voice', label: 'Start MOE Live Voice', category: 'Quick Action', keywords: 'speak talk mic moe', icon: Mic, run: onStartVoice },
      { id: 'screen', label: 'Screen Unknown Caller Live', category: 'Quick Action', keywords: 'phone unknown call gatekeeper', icon: PhoneIncoming, run: onStartScreener },
      { id: 'briefing', label: 'Play Spoken Executive Briefing', category: 'Quick Action', keywords: 'morning summary audio speak', icon: Volume2, run: onPlayBriefing },
      { id: 'distill', label: 'Analyze Activity & Learn Habits', category: 'Quick Action', keywords: 'habits memory learn routine', icon: Brain, run: onAnalyzeHabits },
      { id: 'nav-command', label: 'Command Deck & Chat', category: 'Navigate', keywords: 'home assistant search scan', icon: Terminal, run: () => onNavigate('command') },
      { id: 'nav-production', label: 'Production Floor & XS–3XL Pipeline', category: 'Navigate', keywords: 'production pipeline cut sew fabric qc dispatch size ratio xs 3xl batch garment floor', icon: Factory, run: () => onNavigate('production') },
      { id: 'nav-meetings', label: 'Voice Meeting Notes & Auto-Extractor', category: 'Navigate', keywords: 'meeting record voice transcribe audio client notes extract tasks', icon: FileAudio, run: () => onNavigate('meetings') },
      { id: 'nav-screener', label: 'Unknown Caller & Message Screener', category: 'Navigate', keywords: 'unknown numbers block answer', icon: PhoneIncoming, run: () => onNavigate('screener') },
      { id: 'nav-orders', label: 'WhatsApp Orders & Production Board', category: 'Navigate', keywords: 'whatsapp order alert notify production board kanban dispatch stage', icon: ShoppingBag, run: () => onNavigate('orders') },
      { id: 'nav-studio', label: 'Design Studio, Mockups & Quote Sheets', category: 'Navigate', keywords: 'artwork graphic techpack mockup colorway supplier blank hoodie tee gsm print screen embroidery costing margin moq quote approval', icon: Shirt, run: () => onNavigate('studio') },
      { id: 'nav-comms', label: 'Gmail & WhatsApp Drafter', category: 'Navigate', keywords: 'email inbox reply template', icon: Mail, run: () => onNavigate('communications') },
      { id: 'nav-schedule', label: 'Calendar, Reminders & Tasks', category: 'Navigate', keywords: 'schedule todo event reminder', icon: Calendar, run: () => onNavigate('schedule') },
      { id: 'nav-crm', label: 'Phone Book, Dialer & CRM', category: 'Navigate', keywords: 'phone book dial call facetime sms clients contacts leads vip vcf', icon: Users, run: () => onNavigate('crm') },
      { id: 'nav-vault', label: 'Private Knowledge Vault & Notes', category: 'Navigate', keywords: 'notes sop pricing docs', icon: FileText, run: () => onNavigate('vault') },
      { id: 'nav-habits', label: 'Learned Habits & Routines', category: 'Navigate', keywords: 'preferences patterns rules', icon: Brain, run: () => onNavigate('habits') },
      { id: 'nav-finance', label: 'Invoices, SA 15% VAT & Expenses', category: 'Navigate', keywords: 'invoice tax vat eft bank bill receipt money zar rand', icon: Receipt, run: () => onNavigate('finance') },
      { id: 'nav-privacy', label: 'Privacy, VAT/EFT, Cloud Sync & Voice', category: 'Navigate', keywords: 'export backup wipe voice british cloud sync vat bank eft', icon: Shield, run: () => onNavigate('privacy') },
    ],
    [onAnalyzeHabits, onNavigate, onOpenCameraVision, onOpenHud, onPlayBriefing, onStartScreener, onStartVoice]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.keywords.includes(q)
    );
  }, [actions, query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-20 sm:pt-24 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-[28px] ios-glass-strong"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-5 py-4">
          <Search className="h-5 w-5 text-[#5AC8FA]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Spotlight Search — Jump to a workspace or run an action…"
            className="w-full bg-transparent text-base text-white placeholder-slate-400 outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="ios-glass-btn flex h-8 w-8 items-center justify-center rounded-full text-slate-300 hover:text-white"
            aria-label="Close Spotlight"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2.5 space-y-0.5">
          {filtered.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-slate-400">No matching commands.</p>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    item.run();
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left transition-all hover:bg-white/10 active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-[#5AC8FA]">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="truncate text-sm font-medium text-white">{item.label}</span>
                  </div>
                  <span className="shrink-0 text-xs text-slate-400">{item.category}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
