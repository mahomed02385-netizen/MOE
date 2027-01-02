import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bell,
  Brain,
  Calendar,
  Camera,
  Database,
  ExternalLink,
  Factory,
  FileAudio,
  FileText,
  ListChecks,
  Mail,
  Menu,
  Mic,
  PhoneIncoming,
  Receipt,
  Search,
  Shield,
  Shirt,
  ShoppingBag,
  Terminal,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import type {
  AssistantSettings,
  AuditRecord,
  AutomationRunLog,
  CalendarEventSummary,
  ChatMessage,
  ConfirmActionState,
  CrmContact,
  ExpenseRecord,
  GmailMessageSummary,
  HabitCategory,
  InvoiceRecord,
  IphoneActivityEvent,
  IphoneActivityEventType,
  JarvisAutomation,
  JarvisEngineState,
  LearnedHabit,
  LocalWorkspaceState,
  MeetingNoteRecord,
  MemoryCategory,
  PendingCallAction,
  PersonalMemoryItem,
  PlanStep,
  ProactiveSuggestion,
  QuickTemplate,
  ReminderTask,
  ScreenedInteraction,
  ScreeningRecommendation,
  SupplierBlankItem,
  VaultFolder,
  VaultNote,
  VoiceOption,
  WhatsAppOrder,
  WorkspaceSection,
} from './types';
import {
  buildActiveHabitsSummary,
  buildCompactWorkspaceContext,
  buildWhatsAppLink,
  createBehaviorSignal,
  createId,
  findContactByPhone,
  formatCurrency,
  getNextInvoiceNumber,
  loadLocalWorkspace,
  mergeContactsDeduplicated,
  saveLocalWorkspace,
  searchContacts,
  wipeLocalWorkspace,
} from './services/localVault';
import { clearAccessToken, googleSignIn, initAuth, logout } from './services/googleAuth';
import {
  createCalendarEvent,
  createGoogleContact,
  deleteCalendarEvent,
  fetchCalendarEvents,
  fetchGmailMessages,
  fetchGoogleContacts,
  findGoogleContact,
  sendGmailMessage,
  updateGoogleContact,
  WorkspaceAuthExpiredError,
} from './services/googleWorkspace';
import {
  playAlertChime,
  showBrowserNotification,
  speakAsJarvis,
  stopJarvisSpeech,
  unlockIOSAudio,
} from './services/audioAlerts';
import { useLiveVoice } from './hooks/useLiveVoice';
import { useIphoneContext } from './hooks/useIphoneContext';
import { useMoeBackgroundRuntime } from './services/moeBackgroundEngine';
import { SignedOutLanding } from './components/SignedOutLanding';
import { ConfirmActionModal } from './components/ConfirmActionModal';
import { CallActionModal } from './components/CallActionModal';
import { CommandPalette } from './components/CommandPalette';
import { LiveVoiceDrawer } from './components/LiveVoiceDrawer';
import { JarvisPhoneHud } from './components/JarvisPhoneHud';
import { MoeMemojiAvatar } from './components/MoeHologramPortrait';
import { CommandDeckView } from './components/CommandDeckView';
import { PersonalMemoryView } from './components/PersonalMemoryView';
import { AutomationsView } from './components/AutomationsView';
import { IntelligenceHubView } from './components/IntelligenceHubView';
import { UnknownScreenerView } from './components/UnknownScreenerView';
import { WhatsAppOrdersView } from './components/WhatsAppOrdersView';
import DesignApparelStudioView from './components/DesignApparelStudioView';
import { CommunicationsView } from './components/CommunicationsView';
import { ScheduleRemindersView } from './components/ScheduleRemindersView';
import { CrmView, KnowledgeVaultView } from './components/CrmVaultView';
import { FinanceView } from './components/FinanceView';
import { HabitsView, PrivacySettingsView } from './components/HabitsPrivacyView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { CameraVisionModal } from './components/CameraVisionModal';
import { ProductionPipelineView } from './components/ProductionPipelineView';
import { MeetingNotesView } from './components/MeetingNotesView';
import {
  pushWorkspaceDiffToCloud,
  subscribeFirebaseAuthUser,
  subscribeToCloudWorkspace,
  type CloudMergePatch,
} from './services/cloudSync';

const NAV_ITEMS: Array<{ id: WorkspaceSection; label: string; icon: typeof Terminal }> = [
  { id: 'command', label: 'Command Deck', icon: Terminal },
  { id: 'production', label: 'Production Floor', icon: Factory },
  { id: 'meetings', label: 'Meeting Notes', icon: FileAudio },
  { id: 'intelligence', label: 'Planner & Intel', icon: ListChecks },
  { id: 'automations', label: 'Automations', icon: Workflow },
  { id: 'memory', label: 'Personal Memory', icon: Database },
  { id: 'screener', label: 'Caller Screener', icon: PhoneIncoming },
  { id: 'orders', label: 'WhatsApp Orders', icon: ShoppingBag },
  { id: 'studio', label: 'Design & Apparel', icon: Shirt },
  { id: 'communications', label: 'Gmail & WhatsApp', icon: Mail },
  { id: 'schedule', label: 'Calendar & Tasks', icon: Calendar },
  { id: 'crm', label: 'Phone Book & CRM', icon: Users },
  { id: 'vault', label: 'Knowledge Vault', icon: FileText },
  { id: 'habits', label: 'Learned Habits', icon: Brain },
  { id: 'finance', label: 'Invoices & Expenses', icon: Receipt },
  { id: 'privacy', label: 'Privacy & Voice', icon: Shield },
];

function mergeById<T extends { id: string }>(localItems: T[], cloudItems?: T[]): T[] {
  if (!cloudItems || cloudItems.length === 0) return localItems;
  const map = new Map<string, T>();
  for (const item of localItems) {
    if (item && item.id) map.set(item.id, item);
  }
  for (const item of cloudItems) {
    if (item && item.id) map.set(item.id, item);
  }
  return Array.from(map.values());
}

export default function App() {
  // Google Workspace Auth state
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [localOnlyMode, setLocalOnlyMode] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Live Google Workspace data (strictly real API responses; never fake seed data)
  const [gmailMessages, setGmailMessages] = useState<GmailMessageSummary[]>([]);
  const [isLoadingGmail, setIsLoadingGmail] = useState(false);
  const [gmailError, setGmailError] = useState<string | null>(null);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventSummary[]>([]);
  const [isLoadingCalendar, setIsLoadingCalendar] = useState(false);
  const [calendarError, setCalendarError] = useState<string | null>(null);

  // Local-first privacy vault state
  const [workspace, setWorkspace] = useState<LocalWorkspaceState>(() => loadLocalWorkspace());
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;
  const tokenRef = useRef(token);
  tokenRef.current = token;
  const gmailRef = useRef(gmailMessages);
  gmailRef.current = gmailMessages;
  const calendarRef = useRef(calendarEvents);
  calendarRef.current = calendarEvents;

  // Navigation & UI overlays
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('command');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(null);
  const [pendingCallAction, setPendingCallAction] = useState<PendingCallAction | null>(null);
  const [isSyncingGoogleContacts, setIsSyncingGoogleContacts] = useState(false);
  const [voiceDrawerOpen, setVoiceDrawerOpen] = useState(false);
  const [cameraVisionOpen, setCameraVisionOpen] = useState(false);
  const [hudOpen, setHudOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<{
    state: 'signed_out' | 'syncing' | 'synced' | 'error';
    syncedCount: number;
    lastSyncedAt?: string;
    email?: string | null;
    error?: string;
  }>({ state: 'signed_out', syncedCount: 0 });
  const applyingCloudRef = useRef(false);
  const [screeningNumber, setScreeningNumber] = useState<string>('');
  const [isFinalizingScreen, setIsFinalizingScreen] = useState(false);
  const [webhookConnected, setWebhookConnected] = useState(false);
  const [voices, setVoices] = useState<VoiceOption[]>([
    { id: 'Charon', displayName: 'Charon (Refined Executive)', accent: 'British' },
  ]);

  // AI action & unified execution engine states
  const [briefingScript, setBriefingScript] = useState<string | null>(null);
  const [isGeneratingBriefing, setIsGeneratingBriefing] = useState(false);
  const [isSpeakingAudio, setIsSpeakingAudio] = useState(false);
  const [isSendingChat, setIsSendingChat] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [isDistillingHabits, setIsDistillingHabits] = useState(false);
  const [engineState, setEngineState] = useState<JarvisEngineState>('IDLE');
  const [runningAutomationId, setRunningAutomationId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const liveVoice = useLiveVoice();

  const jarvisState: JarvisEngineState = useMemo(() => {
    if (confirmAction) return 'AWAITING_APPROVAL';
    if (engineState !== 'IDLE') return engineState;
    if (liveVoice.status === 'live') return 'LISTENING';
    return 'IDLE';
  }, [confirmAction, engineState, liveVoice.status]);

  // Persist local vault strictly in browser localStorage
  useEffect(() => {
    saveLocalWorkspace(workspace);
  }, [workspace]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  // Cross-Device Firebase Firestore Cloud Sync (iPhone <-> Desktop)
  useEffect(() => {
    const unsub = subscribeFirebaseAuthUser((fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setCloudSyncStatus({ state: 'signed_out', syncedCount: 0 });
      } else {
        setCloudSyncStatus((prev) => ({
          ...prev,
          state: 'syncing',
          email: fbUser.email,
          error: undefined,
        }));
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;

    const applyCloudPatch = (patch: CloudMergePatch) => {
      applyingCloudRef.current = true;
      setWorkspace((prev) => ({
        ...prev,
        settings: patch.settingsPatch ? { ...prev.settings, ...patch.settingsPatch } : prev.settings,
        orders: mergeById(prev.orders, patch.orders),
        reminders: mergeById(prev.reminders, patch.reminders),
        contacts: mergeById(prev.contacts, patch.contacts),
        invoices: mergeById(prev.invoices, patch.invoices),
        expenses: mergeById(prev.expenses, patch.expenses),
        memories: mergeById(prev.memories || [], patch.memories),
        notes: mergeById(prev.notes, patch.notes),
        suppliers: mergeById(prev.suppliers || [], patch.suppliers),
        meetings: mergeById(prev.meetings || [], patch.meetings),
        habits: mergeById(prev.habits, patch.habits),
        automations: mergeById(prev.automations || [], patch.automations),
      }));
      setTimeout(() => {
        applyingCloudRef.current = false;
      }, 600);
    };

    const unsub = subscribeToCloudWorkspace(
      firebaseUser,
      applyCloudPatch,
      ({ syncedCount, lastSyncedAt, error }) => {
        setCloudSyncStatus({
          state: error ? 'error' : 'synced',
          syncedCount,
          lastSyncedAt,
          email: firebaseUser.email,
          error,
        });
      }
    );

    return unsub;
  }, [firebaseUser]);

  // Debounced background push to Firestore whenever local workspace updates
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified || applyingCloudRef.current) return;
    const timer = setTimeout(() => {
      if (applyingCloudRef.current) return;
      pushWorkspaceDiffToCloud(firebaseUser, workspaceRef.current)
        .then((writes) => {
          if (writes > 0) {
            setCloudSyncStatus((prev) => ({
              ...prev,
              state: 'synced',
              lastSyncedAt: new Date().toISOString(),
              email: firebaseUser.email,
              error: undefined,
            }));
          }
        })
        .catch((err) => {
          setCloudSyncStatus((prev) => ({
            ...prev,
            state: 'error',
            error: err instanceof Error ? err.message : 'Cloud sync failed.',
          }));
        });
    }, 2500);
    return () => clearTimeout(timer);
  }, [firebaseUser, workspace]);

  const handleSyncCloudNow = useCallback(async () => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      showToast('Sign in with Google first to sync across devices.');
      return;
    }
    setCloudSyncStatus((prev) => ({ ...prev, state: 'syncing', error: undefined }));
    try {
      const writes = await pushWorkspaceDiffToCloud(firebaseUser, workspaceRef.current, true);
      setCloudSyncStatus((prev) => ({
        ...prev,
        state: 'synced',
        lastSyncedAt: new Date().toISOString(),
        email: firebaseUser.email,
        error: undefined,
      }));
      showToast(`Cloud vault synced (${writes} record${writes === 1 ? '' : 's'} updated).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cloud sync failed.';
      setCloudSyncStatus((prev) => ({ ...prev, state: 'error', error: msg }));
      showToast('Cloud sync encountered an error — check Privacy & Voice settings.');
    }
  }, [firebaseUser, showToast]);

  // Unlock iOS Safari Web Audio on first user touch/click
  useEffect(() => {
    const unlock = () => unlockIOSAudio();
    window.addEventListener('touchstart', unlock, { once: true, passive: true });
    window.addEventListener('click', unlock, { once: true });
    return () => {
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('click', unlock);
    };
  }, []);

  // Load British voices catalog on startup and adopt genuine en-GB male voice by default
  useEffect(() => {
    fetch('/api/voice/list')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.voices) && data.voices.length > 0) {
          setVoices(data.voices);
        }
        if (data.defaultVoice && data.defaultVoice !== 'Charon') {
          setWorkspace((prev) =>
            prev.settings.liveVoiceId === 'Charon'
              ? { ...prev, settings: { ...prev.settings, liveVoiceId: data.defaultVoice } }
              : prev
          );
        }
      })
      .catch(() => {});
  }, []);

  // Global Cmd+K / Ctrl+K command palette shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Initialize Firebase Auth listener (in-memory token only)
  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, accessToken) => {
        setUser(signedInUser);
        setToken(accessToken);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      (returningUserEmail) => {
        setUser(null);
        setToken(null);
        if (returningUserEmail) {
          setAuthNotice(
            `Welcome back, ${returningUserEmail}. Tap Sign in with Google to refresh live Gmail, Calendar & Contacts for this session.`
          );
        }
        setNeedsAuth(true);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const handleWorkspaceAuthExpired = useCallback(() => {
    clearAccessToken();
    setToken(null);
    setGmailMessages([]);
    setCalendarEvents([]);
    setAuthNotice('Your Google session expired. Sign in again to refresh live Gmail and Calendar.');
    showToast('Google Workspace session expired — sign in again to refresh Gmail & Calendar.');
  }, [showToast]);

  const loadGmail = useCallback(
    async (accessToken: string, query = '') => {
      setIsLoadingGmail(true);
      setGmailError(null);
      try {
        const msgs = await fetchGmailMessages(accessToken, query, 15);
        setGmailMessages(msgs);
      } catch (err) {
        if (err instanceof WorkspaceAuthExpiredError) {
          handleWorkspaceAuthExpired();
        } else {
          setGmailError(err instanceof Error ? err.message : 'Unable to load Gmail.');
        }
      } finally {
        setIsLoadingGmail(false);
      }
    },
    [handleWorkspaceAuthExpired]
  );

  const loadCalendar = useCallback(
    async (accessToken: string) => {
      setIsLoadingCalendar(true);
      setCalendarError(null);
      try {
        const events = await fetchCalendarEvents(accessToken, 20);
        setCalendarEvents(events);
      } catch (err) {
        if (err instanceof WorkspaceAuthExpiredError) {
          handleWorkspaceAuthExpired();
        } else {
          setCalendarError(err instanceof Error ? err.message : 'Unable to load Google Calendar.');
        }
      } finally {
        setIsLoadingCalendar(false);
      }
    },
    [handleWorkspaceAuthExpired]
  );

  const handleImportContactsBulk = useCallback(
    (
      items: Array<{
        name: string;
        company: string;
        whatsappPhone: string;
        email: string;
        notes: string;
      }>,
      sourceLabel: string
    ) => {
      const { merged, addedCount, skippedCount } = mergeContactsDeduplicated(
        workspaceRef.current.contacts,
        items
      );
      setWorkspace((prev) => ({ ...prev, contacts: merged }));
      if (addedCount > 0) {
        showToast(
          `Synced ${addedCount} new contact${addedCount === 1 ? '' : 's'} from ${sourceLabel}${skippedCount > 0 ? ` (${skippedCount} already saved)` : ''}.`
        );
      } else {
        showToast(`Phone book already up to date with ${sourceLabel}.`);
      }
    },
    [showToast]
  );

  const handleSyncGoogleContacts = useCallback(
    async (overrideToken?: string, silentOnError = false) => {
      const activeToken = overrideToken || token;
      if (!activeToken) {
        if (!silentOnError) showToast('Sign in with Google to sync your Google Contacts.');
        return;
      }
      setIsSyncingGoogleContacts(true);
      try {
        const imported = await fetchGoogleContacts(activeToken, 250);
        if (imported.length === 0) {
          if (!silentOnError) showToast('No Google Contacts found on this account.');
        } else {
          handleImportContactsBulk(imported, 'Google Contacts');
        }
      } catch (err) {
        if (err instanceof WorkspaceAuthExpiredError) {
          handleWorkspaceAuthExpired();
        } else if (!silentOnError) {
          showToast(err instanceof Error ? err.message : 'Unable to sync Google Contacts.');
        }
      } finally {
        setIsSyncingGoogleContacts(false);
      }
    },
    [handleImportContactsBulk, handleWorkspaceAuthExpired, showToast, token]
  );

  const handleForegroundResume = useCallback(() => {
    const activeToken = tokenRef.current;
    if (!activeToken) return;
    void Promise.all([
      loadGmail(activeToken),
      loadCalendar(activeToken),
      handleSyncGoogleContacts(activeToken, true),
    ]);
  }, [handleSyncGoogleContacts, loadCalendar, loadGmail]);

  const {
    iphoneContext,
    locationLoading,
    locationError,
    requestLocation,
    markSyncedNow,
  } = useIphoneContext({
    onForegroundResume: handleForegroundResume,
  });

  useMoeBackgroundRuntime(workspace);

  const handleAddIphoneEvent = useCallback(
    (ev: Omit<IphoneActivityEvent, 'id' | 'timestamp'>) => {
      const entry: IphoneActivityEvent = {
        ...ev,
        id: createId('iph'),
        timestamp: new Date().toISOString(),
      };
      setWorkspace((prev) => ({
        ...prev,
        iphoneEvents: [entry, ...(prev.iphoneEvents || [])].slice(0, 50),
      }));
      showToast(`iPhone update logged: ${entry.title}`);
    },
    [showToast]
  );

  const handleLogin = useCallback(async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setToken(result.accessToken);
        setNeedsAuth(false);
        setLocalOnlyMode(false);
        if (!workspaceRef.current.settings.ownerName && result.user.displayName) {
          setWorkspace((prev) => ({
            ...prev,
            settings: {
              ...prev.settings,
              ownerName: prev.settings.ownerName || result.user.displayName || '',
            },
          }));
        }
        await Promise.all([
          loadGmail(result.accessToken),
          loadCalendar(result.accessToken),
          handleSyncGoogleContacts(result.accessToken, true),
        ]);
        markSyncedNow();
      }
    } catch {
      setAuthNotice('Sign-in was cancelled or blocked. Please allow pop-ups and try again.');
    } finally {
      setIsLoggingIn(false);
    }
  }, [handleSyncGoogleContacts, loadCalendar, loadGmail, markSyncedNow]);

  const handleLogout = useCallback(async () => {
    await logout();
    setUser(null);
    setToken(null);
    setGmailMessages([]);
    setCalendarEvents([]);
    setNeedsAuth(true);
    setLocalOnlyMode(false);
  }, []);

  const logSignal = useCallback((eventType: string, summary: string) => {
    setWorkspace((prev) => {
      if (!prev.settings.autoLearnHabits) return prev;
      const sig = createBehaviorSignal(eventType, summary);
      return {
        ...prev,
        signals: [sig, ...prev.signals].slice(0, 200),
      };
    });
  }, []);

  const appendAuditRecord = useCallback(
    (entry: Omit<AuditRecord, 'id' | 'timestamp'>) => {
      const record: AuditRecord = {
        ...entry,
        id: createId('aud'),
        timestamp: new Date().toISOString(),
      };
      setWorkspace((prev) => ({
        ...prev,
        auditLog: [record, ...(prev.auditLog || [])].slice(0, 150),
      }));
    },
    []
  );

  const confirmAndCreateGoogleContact = useCallback(
    (localContact: CrmContact) => {
      setConfirmAction({
        title: 'Save Contact to Google & iPhone Contacts?',
        description:
          'This contact is saved in your local Phone Book. Confirm below to also create it in Google Contacts (which syncs directly to your iPhone Contacts).',
        confirmLabel: 'Sync to Google Contacts',
        details: [
          { label: 'Name', value: localContact.name },
          ...(localContact.company ? [{ label: 'Company', value: localContact.company }] : []),
          ...(localContact.whatsappPhone ? [{ label: 'Phone', value: localContact.whatsappPhone }] : []),
          ...(localContact.email ? [{ label: 'Email', value: localContact.email }] : []),
          ...(localContact.notes ? [{ label: 'Notes', value: localContact.notes }] : []),
        ],
        onConfirm: async () => {
          const freshToken = tokenRef.current;
          if (!freshToken) throw new Error('Google session expired. Please sign in again.');
          try {
            const created = await createGoogleContact(freshToken, {
              name: localContact.name,
              company: localContact.company,
              whatsappPhone: localContact.whatsappPhone,
              email: localContact.email,
              notes: localContact.notes,
            });
            setWorkspace((prev) => ({
              ...prev,
              contacts: prev.contacts.map((c) =>
                c.id === localContact.id
                  ? { ...c, googleResourceName: created.resourceName, googleEtag: created.etag }
                  : c
              ),
            }));
            showToast(`Added ${localContact.name} to Google & iPhone Contacts.`);
            logSignal('google_contact_created', `Synced new contact ${localContact.name} to Google Contacts`);
          } catch (err) {
            if (err instanceof WorkspaceAuthExpiredError) {
              handleWorkspaceAuthExpired();
            }
            throw err;
          }
        },
      });
    },
    [handleWorkspaceAuthExpired, logSignal, showToast]
  );

  const confirmAndUpdateContact = useCallback(
    (existing: CrmContact, patch: Partial<CrmContact>, syncToGoogle: boolean) => {
      const merged: CrmContact = { ...existing, ...patch };
      if (!syncToGoogle || !tokenRef.current) {
        setWorkspace((prev) => ({
          ...prev,
          contacts: prev.contacts.map((c) => (c.id === existing.id ? merged : c)),
        }));
        showToast(`Updated ${merged.name} in Phone Book.`);
        logSignal('crm_edit', `Updated contact: ${merged.name}`);
        return;
      }

      const details: Array<{ label: string; value: string }> = [
        { label: 'Name', value: merged.name },
      ];
      if (merged.company) details.push({ label: 'Company', value: merged.company });
      if (merged.whatsappPhone) details.push({ label: 'Phone', value: merged.whatsappPhone });
      if (merged.email) details.push({ label: 'Email', value: merged.email });
      if (merged.stage) details.push({ label: 'Stage', value: merged.stage });
      if (merged.notes) details.push({ label: 'Notes', value: merged.notes });

      setConfirmAction({
        title: `Update ${existing.name} in Phone Book & Google/iPhone Contacts?`,
        description:
          'Review the updated contact details below. Confirming saves changes locally and pushes them to Google Contacts (syncing to your iPhone).',
        confirmLabel: 'Save & Sync Update',
        details,
        onConfirm: async () => {
          const freshToken = tokenRef.current;
          if (!freshToken) throw new Error('Google session expired. Please sign in again.');
          try {
            let resourceName = existing.googleResourceName;
            if (!resourceName) {
              const found = await findGoogleContact(
                freshToken,
                existing.whatsappPhone || existing.email || existing.name
              );
              resourceName = found?.resourceName;
            }
            const googleResult = resourceName
              ? await updateGoogleContact(freshToken, resourceName, {
                  name: merged.name,
                  company: merged.company,
                  whatsappPhone: merged.whatsappPhone,
                  email: merged.email,
                  notes: merged.notes,
                })
              : await createGoogleContact(freshToken, {
                  name: merged.name,
                  company: merged.company,
                  whatsappPhone: merged.whatsappPhone,
                  email: merged.email,
                  notes: merged.notes,
                });

            setWorkspace((prev) => ({
              ...prev,
              contacts: prev.contacts.map((c) =>
                c.id === existing.id
                  ? {
                      ...merged,
                      googleResourceName: googleResult.resourceName || merged.googleResourceName,
                      googleEtag: googleResult.etag || merged.googleEtag,
                    }
                  : c
              ),
            }));
            showToast(`Updated ${merged.name} in Phone Book & Google/iPhone Contacts.`);
            logSignal('google_contact_updated', `Updated ${merged.name} in Google Contacts`);
          } catch (err) {
            if (err instanceof WorkspaceAuthExpiredError) {
              handleWorkspaceAuthExpired();
            }
            throw err;
          }
        },
      });
    },
    [handleWorkspaceAuthExpired, logSignal, showToast]
  );

  const speakText = useCallback(async (text: string, overrideVoice?: string) => {
    try {
      setIsSpeakingAudio(true);
      await speakAsJarvis(
        text,
        overrideVoice || workspaceRef.current.settings.liveVoiceId,
        workspaceRef.current.settings.speakingRate ?? 1.0
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to play speech.');
    } finally {
      setIsSpeakingAudio(false);
    }
  }, [showToast]);

  const habitsText = useMemo(() => buildActiveHabitsSummary(workspace), [workspace]);

  const workspaceContext = useMemo(
    () =>
      buildCompactWorkspaceContext(workspace, {
        unreadGmailCount: token ? gmailMessages.filter((m) => m.unread).length : undefined,
        nextEvents: token ? calendarEvents.slice(0, 4).map((e) => `${e.summary} (${e.start})`) : undefined,
        iphoneContext,
      }),
    [calendarEvents, gmailMessages, iphoneContext, token, workspace]
  );

  // Order alert handler (chime + spoken J.A.R.V.I.S. alert + desktop notification)
  const handleOrderDetected = useCallback(
    (order: WhatsAppOrder, spokenAnnouncement?: string) => {
      setWorkspace((prev) => ({ ...prev, orders: [order, ...prev.orders] }));
      const s = workspaceRef.current.settings;
      if (s.soundAlertsEnabled) playAlertChime('order');
      showBrowserNotification(
        `New WhatsApp Order: ${order.customerName}`,
        `${order.items.map((i) => `${i.qty}x ${i.name}`).join(', ')} · ${formatCurrency(order.estimatedTotal, order.currency)}`
      );
      if (s.spokenAlertsEnabled) {
        const line =
          spokenAnnouncement ||
          `Pardon the interruption, ${s.honorific || 'sir'}. A new WhatsApp order has arrived from ${order.customerName} totaling ${formatCurrency(order.estimatedTotal, order.currency)}.`;
        speakText(line);
      }
      showToast(`New WhatsApp order detected from ${order.customerName}`);
    },
    [showToast, speakText]
  );

  // Unknown caller/message alert handler
  const handleAddScreened = useCallback(
    (item: ScreenedInteraction, spokenVerdict?: string) => {
      setWorkspace((prev) => ({ ...prev, screened: [item, ...prev.screened] }));
      const s = workspaceRef.current.settings;
      if (s.soundAlertsEnabled) playAlertChime('screener');
      showBrowserNotification(
        `Unknown Number Screened: ${item.claimedName || item.phoneNumber}`,
        `${item.purposeSummary} (${item.recommendation.replace('_', ' ')})`
      );
      if (s.spokenAlertsEnabled && spokenVerdict) {
        speakText(spokenVerdict);
      }
      showToast(`Screened ${item.phoneNumber} — ${item.recommendation.replace('_', ' ')}`);
    },
    [showToast, speakText]
  );

  // Optional live WhatsApp Business Cloud webhook SSE subscription
  useEffect(() => {
    if (needsAuth && !localOnlyMode) return;
    const es = new EventSource('/api/whatsapp/events');
    es.onopen = () => setWebhookConnected(true);
    es.onerror = () => setWebhookConnected(false);
    es.onmessage = async (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type !== 'whatsapp_incoming' || !data.text) return;

        const current = workspaceRef.current;
        const known = findContactByPhone(current.contacts, data.from || '');

        // If sender is unknown, automatically screen them
        if (!known && data.from) {
          const scrRes = await fetch('/api/screener/evaluate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              phoneNumber: data.from,
              channel: 'whatsapp',
              messages: [{ speaker: 'caller', text: data.text }],
              ownerName: current.settings.ownerName,
              honorific: current.settings.honorific,
              businessName: current.settings.businessName,
              habitsText: buildActiveHabitsSummary(current),
            }),
          });
          if (scrRes.ok) {
            const scr = await scrRes.json();
            handleAddScreened(
              {
                id: createId('scr'),
                channel: 'whatsapp',
                phoneNumber: data.from,
                isKnownContact: false,
                claimedName: scr.claimedName || data.contactName || 'Unknown Sender',
                claimedOrg: scr.claimedOrg || '',
                purposeSummary: scr.purposeSummary || data.text,
                isPotentialOrder: Boolean(scr.isPotentialOrder),
                recommendation: (scr.recommendation as ScreeningRecommendation) || 'callback_later',
                recommendationReason: scr.recommendationReason || 'Incoming message from unknown WhatsApp number.',
                screeningQuestionDraft: scr.screeningQuestionDraft || current.settings.screenerGreeting,
                spokenVerdict: scr.spokenVerdict,
                ownerWhatsAppBrief: scr.ownerWhatsAppBrief,
                conversationLog: [{ speaker: 'caller', text: data.text, timestamp: new Date().toISOString() }],
                status: 'screened_ready',
                alertAcknowledged: false,
                createdAt: new Date().toISOString(),
              },
              scr.spokenVerdict
            );
          }
        }

        // Also check whether the incoming WhatsApp message is a customer order
        const ordRes = await fetch('/api/orders/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: data.text,
            currency: current.settings.currency,
            businessName: current.settings.businessName,
            habitsText: buildActiveHabitsSummary(current),
            senderHint: `${data.contactName || ''} ${data.from || ''}`.trim(),
          }),
        });
        if (ordRes.ok) {
          const ord = await ordRes.json();
          if (ord.isOrder) {
            const rawSpecs = ord.apparelSpecs;
            const sizeMap: Record<string, number> = {};
            let totalUnits = 0;
            if (Array.isArray(rawSpecs?.sizeBreakdown)) {
              for (const entry of rawSpecs.sizeBreakdown) {
                const sz = String(entry?.size || '').trim().toUpperCase();
                const q = Number(entry?.qty) || 0;
                if (sz && q > 0) {
                  sizeMap[sz] = (sizeMap[sz] || 0) + q;
                  totalUnits += q;
                }
              }
            }
            const hasSpecs = Boolean(
              rawSpecs?.garmentType ||
                rawSpecs?.fabricGsm ||
                rawSpecs?.colorway ||
                rawSpecs?.printMethod ||
                Object.keys(sizeMap).length > 0
            );
            handleOrderDetected(
              {
                id: createId('ord'),
                source: 'whatsapp_webhook',
                customerName: ord.customerName || data.contactName || 'WhatsApp Customer',
                phone: ord.phone || data.from || '',
                items: Array.isArray(ord.items) && ord.items.length > 0 ? ord.items : [{ name: 'Order request', qty: 1, unitPrice: Number(ord.estimatedTotal) || 0 }],
                estimatedTotal: Number(ord.estimatedTotal) || 0,
                currency: ord.currency || current.settings.currency,
                deliveryNotes: ord.deliveryNotes || '',
                urgency: ord.urgency || 'normal',
                status: 'new',
                rawMessage: data.text,
                suggestedCustomerReply: ord.suggestedCustomerReply,
                suggestedOwnerAlert: ord.suggestedOwnerAlert,
                apparelSpecs: hasSpecs
                  ? {
                      garmentType: rawSpecs.garmentType || undefined,
                      fabricGsm: rawSpecs.fabricGsm || undefined,
                      colorway: rawSpecs.colorway || undefined,
                      printMethod: rawSpecs.printMethod || undefined,
                      targetDispatchDate: rawSpecs.targetDispatchDate || undefined,
                      sizeBreakdown: Object.keys(sizeMap).length > 0 ? sizeMap : undefined,
                      totalUnits: totalUnits > 0 ? totalUnits : undefined,
                      productionStage: 'artwork_pending',
                    }
                  : undefined,
                alertAcknowledged: false,
                createdAt: new Date().toISOString(),
              },
              ord.spokenAnnouncement
            );
          }
        }
      } catch {
        // ignore malformed SSE event
      }
    };
    return () => {
      es.close();
      setWebhookConnected(false);
    };
  }, [handleAddScreened, handleOrderDetected, localOnlyMode, needsAuth]);

  // Local reminder due-time checker (every 30 seconds)
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      const due = workspaceRef.current.reminders.filter(
        (r) => !r.completed && !r.notified && r.dueAt && new Date(r.dueAt).getTime() <= now
      );
      if (due.length === 0) return;
      const dueIds = new Set(due.map((d) => d.id));
      setWorkspace((prev) => ({
        ...prev,
        reminders: prev.reminders.map((r) => (dueIds.has(r.id) ? { ...r, notified: true } : r)),
      }));
      const first = due[0];
      if (workspaceRef.current.settings.soundAlertsEnabled) playAlertChime('reminder');
      showBrowserNotification('MOE Reminder Due', first.title);
      showToast(`Reminder due: ${first.title}`);
    }, 30000);
    return () => clearInterval(timer);
  }, [showToast]);

  // Shared local tool executor for both Jarvis Chat and Gemini Live Voice
  const executeLocalTool = useCallback(
    async (
      name: string,
      args: Record<string, unknown>
    ): Promise<{ summary: string; payload: Record<string, unknown> }> => {
      const current = workspaceRef.current;
      const s = current.settings;

      if (name === 'lookupContact') {
        const query = String(args.query || '').trim();
        const matches = searchContacts(current.contacts, query).slice(0, 5);
        if (matches.length === 0) {
          return {
            summary: `No contact matching "${query}" in phone book`,
            payload: { status: 'not_found', query, contacts: [] },
          };
        }
        return {
          summary: `Found ${matches.length} contact(s) for "${query}"`,
          payload: {
            status: 'found',
            contacts: matches.map((c) => ({
              name: c.name,
              company: c.company,
              phone: c.whatsappPhone,
              email: c.email,
              stage: c.stage,
            })),
          },
        };
      }

      if (name === 'placePhoneCall') {
        const requestedName = String(args.contactName || '').trim();
        const explicitPhone = String(args.phoneNumber || '').trim();
        const rawChannel = String(args.channel || 'phone').toLowerCase();
        const channel: PendingCallAction['channel'] =
          rawChannel === 'whatsapp' || rawChannel === 'sms' || rawChannel === 'facetime'
            ? rawChannel
            : 'phone';
        const message = String(args.message || '').trim() || undefined;
        const note = String(args.note || '').trim() || undefined;

        const matched =
          requestedName && !explicitPhone
            ? searchContacts(current.contacts, requestedName).find((c) => c.whatsappPhone.trim())
            : requestedName
              ? searchContacts(current.contacts, requestedName)[0]
              : undefined;

        const resolvedPhone = explicitPhone || matched?.whatsappPhone || '';
        const resolvedName = matched?.name || requestedName || resolvedPhone || 'Contact';

        if (!resolvedPhone) {
          return {
            summary: `No phone number saved for ${resolvedName}`,
            payload: {
              status: 'missing_phone_number',
              contactName: resolvedName,
              message: `I could not find a phone number for ${resolvedName} in your synced phone book. Please sync Google Contacts or import your iPhone .vcf file in Phone Book & CRM.`,
            },
          };
        }

        setPendingCallAction({
          contactName: resolvedName,
          company: matched?.company || undefined,
          phoneNumber: resolvedPhone,
          channel,
          message,
          note,
        });
        logSignal('outbound_call', `Prepared ${channel} to ${resolvedName} (${resolvedPhone})`);

        return {
          summary: `Ready to ${channel === 'phone' ? 'call' : channel} ${resolvedName} (${resolvedPhone})`,
          payload: {
            status: 'dial_sheet_ready',
            contactName: resolvedName,
            phoneNumber: resolvedPhone,
            channel,
            instruction: 'The one-tap call sheet is now open on screen for the user to confirm.',
          },
        };
      }

      if (name === 'browseWeb') {
        const query = String(args.query || '').trim();
        const url = String(args.url || '').trim();
        try {
          const res = await fetch('/api/web/browse', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              query,
              url: url || undefined,
              honorific: s.honorific || 'sir',
            }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Web browse failed.');
          const sources = Array.isArray(data.sources) ? data.sources.slice(0, 6) : [];
          if (sources.length > 0) {
            liveVoice.appendWebSources(query || url, sources);
            const webLogMsg: ChatMessage = {
              id: createId('msg'),
              role: 'assistant',
              text: String(data.answer || `Web lookup completed for "${query || url}".`),
              timestamp: new Date().toISOString(),
              sources,
              toolActions: [`Browsed live web for "${query || url}"`],
            };
            setWorkspace((prev) => ({
              ...prev,
              chatHistory: [...prev.chatHistory, webLogMsg],
            }));
          }
          logSignal('web_browse', `Browsed web: ${query || url}`);
          return {
            summary: `Browsed live web for "${query || url}"`,
            payload: {
              status: 'ok',
              answer: data.answer,
              sources: sources.slice(0, 4),
            },
          };
        } catch (err) {
          return {
            summary: `Web search failed`,
            payload: {
              status: 'error',
              error: err instanceof Error ? err.message : 'Unable to browse the web right now.',
            },
          };
        }
      }

      if (name === 'searchGmail') {
        const activeToken = tokenRef.current;
        if (!activeToken) {
          return {
            summary: 'Gmail not connected in this session',
            payload: {
              status: 'not_connected',
              message: 'Google Workspace is not signed in right now. Please sign in with Google to search Gmail.',
            },
          };
        }
        const rawQ = String(args.query || '').trim();
        const gmailQ =
          !rawQ || rawQ.toLowerCase() === 'all'
            ? ''
            : rawQ.toLowerCase() === 'unread'
              ? 'is:unread'
              : rawQ;
        const maxResults = Math.min(10, Math.max(1, Number(args.maxResults) || 6));
        try {
          const msgs = await fetchGmailMessages(activeToken, gmailQ, maxResults);
          if (!gmailQ) setGmailMessages(msgs);
          return {
            summary: `Found ${msgs.length} Gmail thread(s) for "${rawQ || 'recent'}"`,
            payload: {
              status: 'ok',
              count: msgs.length,
              messages: msgs.map((m) => ({
                from: m.from,
                subject: m.subject,
                date: m.date,
                unread: m.unread,
                snippet: m.snippet.slice(0, 180),
              })),
            },
          };
        } catch (err) {
          if (err instanceof WorkspaceAuthExpiredError) {
            handleWorkspaceAuthExpired();
            return { summary: 'Google session expired', payload: { status: 'auth_expired' } };
          }
          const fallback = gmailRef.current.slice(0, maxResults);
          return {
            summary: `Returned ${fallback.length} cached Gmail thread(s)`,
            payload: {
              status: 'ok',
              messages: fallback.map((m) => ({
                from: m.from,
                subject: m.subject,
                date: m.date,
                unread: m.unread,
                snippet: m.snippet.slice(0, 180),
              })),
            },
          };
        }
      }

      if (name === 'draftOrSendGmail') {
        const activeToken = tokenRef.current;
        if (!activeToken) {
          return {
            summary: 'Gmail not connected — sign in with Google first',
            payload: {
              status: 'not_connected',
              message: 'Please sign in with Google Workspace before sending email.',
            },
          };
        }
        const rawTo = String(args.to || '').trim();
        const subject = String(args.subject || 'Message from MOE').trim();
        const body = String(args.body || '').trim();
        let resolvedEmail = rawTo;
        let recipientLabel = rawTo;
        if (!rawTo.includes('@')) {
          const match = searchContacts(current.contacts, rawTo).find((c) => c.email?.includes('@'));
          if (match?.email) {
            resolvedEmail = match.email.trim();
            recipientLabel = `${match.name} <${resolvedEmail}>`;
          } else {
            return {
              summary: `No email address saved for "${rawTo}"`,
              payload: {
                status: 'missing_email',
                message: `I could not find an email address for ${rawTo} in your Phone Book. Please provide their email address.`,
              },
            };
          }
        }

        setConfirmAction({
          title: 'Confirm & Send Email via Gmail',
          description: 'Review the drafted email below. MOE will only send it once you explicitly confirm.',
          confirmLabel: 'Send Email',
          details: [
            { label: 'To', value: recipientLabel },
            { label: 'Subject', value: subject },
            { label: 'Body', value: body },
          ],
          onConfirm: async () => {
            const freshToken = tokenRef.current;
            if (!freshToken) throw new Error('Google session expired. Please sign in again.');
            await sendGmailMessage(freshToken, { to: resolvedEmail, subject, body });
            showToast(`Email sent to ${resolvedEmail}`);
            logSignal('gmail_sent_assistant', `Sent email "${subject}" to ${resolvedEmail}`);
          },
        });

        return {
          summary: `Opened Gmail confirmation for ${recipientLabel}`,
          payload: {
            status: 'confirmation_modal_opened',
            to: resolvedEmail,
            subject,
            instruction: 'Inform the user that the email draft is open on screen awaiting their one-tap confirmation.',
          },
        };
      }

      if (name === 'listCalendarEvents') {
        const activeToken = tokenRef.current;
        if (!activeToken) {
          return {
            summary: 'Google Calendar not connected in this session',
            payload: {
              status: 'not_connected',
              message: 'Google Workspace is not signed in right now. Sign in with Google to view live Calendar events.',
            },
          };
        }
        const limit = Math.min(15, Math.max(1, Number(args.maxResults) || 8));
        try {
          const events = await fetchCalendarEvents(activeToken, limit);
          setCalendarEvents(events);
          return {
            summary: `Retrieved ${events.length} upcoming calendar event(s)`,
            payload: {
              status: 'ok',
              events: events.map((e) => ({
                summary: e.summary,
                start: e.start,
                end: e.end,
                location: e.location || '',
              })),
            },
          };
        } catch (err) {
          if (err instanceof WorkspaceAuthExpiredError) {
            handleWorkspaceAuthExpired();
            return { summary: 'Google session expired', payload: { status: 'auth_expired' } };
          }
          const fallback = calendarRef.current.slice(0, limit);
          return {
            summary: `Returned ${fallback.length} loaded calendar event(s)`,
            payload: { status: 'ok', events: fallback },
          };
        }
      }

      if (name === 'scheduleCalendarEvent') {
        const activeToken = tokenRef.current;
        if (!activeToken) {
          return {
            summary: 'Google Calendar not connected — sign in with Google first',
            payload: {
              status: 'not_connected',
              message: 'Please sign in with Google Workspace to schedule calendar events.',
            },
          };
        }
        const summary = String(args.summary || 'Meeting').trim();
        const parsedStart = args.startIso ? new Date(String(args.startIso)) : new Date(Date.now() + 3600000);
        const validStart = Number.isNaN(parsedStart.getTime()) ? new Date(Date.now() + 3600000) : parsedStart;
        const parsedEnd = args.endIso ? new Date(String(args.endIso)) : new Date(validStart.getTime() + 3600000);
        const validEnd =
          Number.isNaN(parsedEnd.getTime()) || parsedEnd.getTime() <= validStart.getTime()
            ? new Date(validStart.getTime() + 3600000)
            : parsedEnd;
        const location = String(args.location || '').trim();
        const description = String(args.description || '').trim();

        setConfirmAction({
          title: 'Confirm Google Calendar Event',
          description: 'Review the event details below before MOE adds it to your primary Google Calendar.',
          confirmLabel: 'Schedule Event',
          details: [
            { label: 'Event', value: summary },
            { label: 'Start', value: validStart.toLocaleString() },
            { label: 'End', value: validEnd.toLocaleString() },
            ...(location ? [{ label: 'Location', value: location }] : []),
            ...(description ? [{ label: 'Notes', value: description }] : []),
          ],
          onConfirm: async () => {
            const freshToken = tokenRef.current;
            if (!freshToken) throw new Error('Google session expired. Please sign in again.');
            const created = await createCalendarEvent(freshToken, {
              summary,
              startIso: validStart.toISOString(),
              endIso: validEnd.toISOString(),
              location: location || undefined,
              description: description || undefined,
            });
            setCalendarEvents((prev) => [created, ...prev]);
            showToast(`Scheduled "${created.summary}" on Google Calendar.`);
            logSignal('calendar_event_assistant', `Scheduled "${summary}"`);
          },
        });

        return {
          summary: `Opened Calendar confirmation for "${summary}"`,
          payload: {
            status: 'confirmation_modal_opened',
            summary,
            startIso: validStart.toISOString(),
            instruction: 'Inform the user that the calendar event confirmation is open on screen.',
          },
        };
      }

      if (name === 'createReminder') {
        const title = String(args.title || 'Reminder');
        const task: ReminderTask = {
          id: createId('rem'),
          title,
          notes: String(args.notes || ''),
          dueAt: String(args.dueAt || ''),
          priority: args.priority === 'high' || args.priority === 'low' ? args.priority : 'normal',
          category: args.category === 'personal' ? 'personal' : 'business',
          completed: false,
          notified: false,
          createdAt: new Date().toISOString(),
        };
        setWorkspace((prev) => ({ ...prev, reminders: [task, ...prev.reminders] }));
        logSignal('voice_or_chat_reminder', `Created reminder: ${title}`);
        return { summary: `Added reminder: ${title}`, payload: { status: 'created', id: task.id, title } };
      }

      if (name === 'logWhatsAppOrder') {
        const qty = Number(args.qty) || 1;
        const unitPrice = Number(args.unitPrice) || 0;
        const order: WhatsAppOrder = {
          id: createId('ord'),
          source: 'whatsapp_paste',
          customerName: String(args.customerName || 'Customer'),
          phone: String(args.phone || ''),
          items: [{ name: String(args.itemName || 'Item'), qty, unitPrice }],
          estimatedTotal: qty * unitPrice,
          currency: s.currency,
          deliveryNotes: String(args.deliveryNotes || ''),
          urgency: args.urgency === 'urgent' ? 'urgent' : 'normal',
          status: 'new',
          rawMessage: `Logged via MOE: ${qty}x ${String(args.itemName || 'Item')}`,
          alertAcknowledged: false,
          createdAt: new Date().toISOString(),
        };
        handleOrderDetected(order);
        return { summary: `Logged order for ${order.customerName}`, payload: { status: 'logged', id: order.id } };
      }

      if (name === 'addCrmContact') {
        const validStages: Array<CrmContact['stage']> = ['lead', 'active', 'vip', 'followup', 'blocked'];
        const parsedStage = validStages.includes(args.stage as CrmContact['stage'])
          ? (args.stage as CrmContact['stage'])
          : 'lead';
        const contact: CrmContact = {
          id: createId('crm'),
          name: String(args.name || 'New Contact').trim(),
          company: String(args.company || '').trim(),
          whatsappPhone: String(args.whatsappPhone || '').trim(),
          email: String(args.email || '').trim(),
          stage: parsedStage,
          nextFollowUpAt: '',
          notes: String(args.notes || '').trim(),
          lastOrderTotal: 0,
          createdAt: new Date().toISOString(),
        };
        setWorkspace((prev) => ({ ...prev, contacts: [contact, ...prev.contacts] }));
        logSignal('crm_add', `Added CRM contact: ${contact.name}`);
        if (tokenRef.current) {
          confirmAndCreateGoogleContact(contact);
          return {
            summary: `Saved ${contact.name} locally & opened Google/iPhone Contacts sync confirmation`,
            payload: {
              status: 'saved_locally_and_google_confirmation_opened',
              id: contact.id,
              name: contact.name,
              instruction:
                'Inform the user that the contact is saved locally and a confirmation dialog is open on screen to also add it to Google & iPhone Contacts.',
            },
          };
        }
        return { summary: `Saved ${contact.name} to Phone Book & CRM`, payload: { status: 'saved', id: contact.id } };
      }

      if (name === 'updateContact') {
        const query = String(args.query || '').trim();
        const matched = searchContacts(current.contacts, query)[0];
        if (!matched) {
          return {
            summary: `No contact matching "${query}" found`,
            payload: {
              status: 'not_found',
              query,
              message: `I could not find "${query}" in your Phone Book. Would you like me to add them as a new contact instead?`,
            },
          };
        }

        const validStages: Array<CrmContact['stage']> = ['lead', 'active', 'vip', 'followup', 'blocked'];
        const patch: Partial<CrmContact> = {};
        if (typeof args.newName === 'string' && args.newName.trim()) patch.name = args.newName.trim();
        if (typeof args.company === 'string') patch.company = args.company.trim();
        if (typeof args.whatsappPhone === 'string') patch.whatsappPhone = args.whatsappPhone.trim();
        if (typeof args.email === 'string') patch.email = args.email.trim();
        if (typeof args.stage === 'string' && validStages.includes(args.stage as CrmContact['stage'])) {
          patch.stage = args.stage as CrmContact['stage'];
        }
        if (typeof args.notes === 'string') patch.notes = args.notes.trim();

        const hasGoogle = Boolean(tokenRef.current);
        confirmAndUpdateContact(matched, patch, hasGoogle);
        return {
          summary: hasGoogle
            ? `Opened confirmation to update ${matched.name} in Phone Book & Google/iPhone Contacts`
            : `Updated ${patch.name || matched.name} in Phone Book`,
          payload: hasGoogle
            ? {
                status: 'confirmation_modal_opened',
                contactName: matched.name,
                proposedPatch: patch,
                instruction:
                  'Inform the user that the contact modification confirmation dialog is open on screen to update both the local Phone Book and Google/iPhone Contacts.',
              }
            : {
                status: 'updated_locally',
                contactName: patch.name || matched.name,
                applied: patch,
              },
        };
      }

      if (name === 'createVaultNote') {
        const note: VaultNote = {
          id: createId('note'),
          title: String(args.title || 'Untitled Note'),
          folder: (['SOP', 'Pricing', 'Clients', 'Personal'].includes(String(args.folder))
            ? String(args.folder)
            : 'Personal') as VaultFolder,
          content: String(args.content || ''),
          updatedAt: new Date().toISOString(),
        };
        setWorkspace((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
        logSignal('vault_note', `Saved vault note: ${note.title}`);
        return { summary: `Saved note "${note.title}" to Knowledge Vault`, payload: { status: 'saved', id: note.id } };
      }

      if (name === 'teachHabit') {
        const validCats: HabitCategory[] = ['communication', 'schedule', 'business', 'screening', 'personal'];
        const category = validCats.includes(args.category as HabitCategory)
          ? (args.category as HabitCategory)
          : 'personal';
        const rule = String(args.rule || '').trim();
        if (rule) {
          const habit: LearnedHabit = {
            id: createId('hab'),
            category,
            rule,
            source: 'taught',
            evidence: 'Taught via MOE command',
            active: true,
            pinned: true,
            usageCount: 0,
            updatedAt: new Date().toISOString(),
          };
          setWorkspace((prev) => ({ ...prev, habits: [habit, ...prev.habits] }));
          return { summary: `Learned new habit: ${rule}`, payload: { status: 'learned', rule } };
        }
      }

      if (name === 'createQuickInvoice') {
        const qty = Number(args.qty) || 1;
        const unitPrice = Number(args.unitPrice) || 0;
        const clientNameStr = String(args.clientName || 'Client');
        const matchedClient = searchContacts(current.contacts, clientNameStr)[0];
        const invNum = getNextInvoiceNumber(workspaceRef.current.invoices);
        const inv: InvoiceRecord = {
          id: createId('inv'),
          invoiceNumber: invNum,
          clientName: clientNameStr,
          clientPhone: matchedClient?.whatsappPhone || '',
          clientEmail: matchedClient?.email || '',
          items: [{ name: String(args.itemName || 'Services'), qty, unitPrice }],
          total: qty * unitPrice,
          currency: s.currency,
          status: 'draft',
          dueDate: String(args.dueDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)),
          notes: '',
          createdAt: new Date().toISOString(),
        };
        setWorkspace((prev) => ({ ...prev, invoices: [inv, ...prev.invoices] }));
        return { summary: `Created draft invoice ${invNum} for ${inv.clientName}`, payload: { status: 'created', invoiceNumber: invNum } };
      }

      if (name === 'saveMemory') {
        const validCategories: MemoryCategory[] = [
          'personal',
          'contacts',
          'business',
          'projects',
          'goals',
          'dates',
          'preferences',
          'travel',
          'decisions',
          'instructions',
        ];
        const category: MemoryCategory = validCategories.includes(args.category as MemoryCategory)
          ? (args.category as MemoryCategory)
          : 'preferences';
        const fact = String(args.fact || '').trim();
        const kind: 'fact' | 'assumption' = args.kind === 'assumption' ? 'assumption' : 'fact';
        const sensitive = Boolean(args.sensitive);
        const pinned = Boolean(args.pinned);

        if (!fact) {
          return { summary: 'No memory content provided', payload: { status: 'error', message: 'Empty memory fact' } };
        }

        const commitMemory = () => {
          const item: PersonalMemoryItem = {
            id: createId('mem'),
            category,
            fact,
            kind,
            source: 'conversation',
            sensitive,
            pinned,
            updatedAt: new Date().toISOString(),
          };
          setWorkspace((prev) => ({ ...prev, memories: [item, ...(prev.memories || [])] }));
          logSignal('personal_memory', `Saved ${category} memory: ${fact.slice(0, 60)}`);
          appendAuditRecord({
            toolName: 'saveMemory',
            description: `Stored ${category} memory`,
            permissionLevel: sensitive ? 'sensitive' : 'reversible',
            status: 'completed',
            inputsSummary: fact.slice(0, 100),
            outcome: `Saved ${kind} under ${category}`,
          });
        };

        if (sensitive) {
          setConfirmAction({
            title: 'Confirm Sensitive Personal Memory',
            description:
              'MOE detected sensitive personal or confidential data. Approve below to store it inside your local vault.',
            details: [
              { label: 'Category', value: category },
              { label: 'Type', value: `${kind === 'fact' ? 'Verified Fact' : 'Assumption'} · Sensitive` },
              { label: 'Memory', value: fact },
            ],
            confirmLabel: 'Approve & Store Locally',
            onConfirm: commitMemory,
          });
          appendAuditRecord({
            toolName: 'saveMemory',
            description: 'Sensitive memory confirmation opened',
            permissionLevel: 'sensitive',
            status: 'awaiting_approval',
            inputsSummary: fact.slice(0, 100),
            outcome: 'Awaiting explicit approval before permanent storage',
          });
          return {
            summary: `Opened confirmation to store sensitive ${category} memory`,
            payload: {
              status: 'confirmation_modal_opened',
              category,
              instruction: 'Inform the user that explicit approval is open on screen before storing sensitive memory.',
            },
          };
        }

        commitMemory();
        return {
          summary: `Stored ${category} memory: ${fact.slice(0, 60)}`,
          payload: { status: 'saved', category, kind, fact },
        };
      }

      if (name === 'searchMemory') {
        const q = String(args.query || '').trim().toLowerCase();
        const matches = (current.memories || [])
          .filter((m) => !q || q === 'all' || `${m.category} ${m.fact} ${m.kind}`.toLowerCase().includes(q))
          .slice(0, 8);
        appendAuditRecord({
          toolName: 'searchMemory',
          description: `Searched personal memory for "${q || 'all'}"`,
          permissionLevel: 'read',
          status: 'completed',
          inputsSummary: q || 'all',
          outcome: `Returned ${matches.length} matching memory record(s)`,
        });
        return {
          summary: `Found ${matches.length} personal memory record(s) for "${q || 'all'}"`,
          payload: {
            status: matches.length > 0 ? 'found' : 'not_found',
            memories: matches.map((m) => ({
              category: m.category,
              kind: m.kind,
              fact: m.fact,
              pinned: m.pinned,
            })),
          },
        };
      }

      if (name === 'createAutomation') {
        const autoName = String(args.name || 'Custom MOE Workflow').trim();
        const autoInstruction = String(args.instruction || autoName).trim();
        const triggerSchedule = String(args.triggerSchedule || 'On Demand').trim();
        const auto: JarvisAutomation = {
          id: createId('auto'),
          name: autoName,
          instruction: autoInstruction,
          triggerType: triggerSchedule.toLowerCase().includes('demand') ? 'manual' : 'schedule',
          triggerSchedule,
          status: 'active',
          steps: [
            { id: createId('st'), label: 'Check Upcoming Schedule', action: 'calendar_summary' },
            { id: createId('st'), label: 'Review Important Emails', action: 'gmail_summary' },
            { id: createId('st'), label: 'Review Reminders & Orders', action: 'reminders_check' },
            { id: createId('st'), label: 'Prepare Executive Briefing', action: 'executive_briefing' },
          ],
          runHistory: [],
          createdAt: new Date().toISOString(),
        };
        setWorkspace((prev) => ({ ...prev, automations: [auto, ...(prev.automations || [])] }));
        appendAuditRecord({
          toolName: 'createAutomation',
          description: `Created workflow "${autoName}"`,
          permissionLevel: 'reversible',
          status: 'completed',
          inputsSummary: autoInstruction.slice(0, 100),
          outcome: `Saved active workflow (${triggerSchedule})`,
        });
        return {
          summary: `Created automation "${autoName}" (${triggerSchedule})`,
          payload: { status: 'created', id: auto.id, name: autoName },
        };
      }

      return { summary: `Completed ${name}`, payload: { status: 'ok' } };
    },
    [
      appendAuditRecord,
      confirmAndCreateGoogleContact,
      confirmAndUpdateContact,
      handleOrderDetected,
      handleWorkspaceAuthExpired,
      liveVoice,
      logSignal,
      showToast,
    ]
  );

  // Execute a saved JARVIS Automation genuinely across live integrations & vault
  const handleRunAutomation = useCallback(
    async (automation: JarvisAutomation) => {
      setRunningAutomationId(automation.id);
      setEngineState('EXECUTING');
      const stepResults: Array<{ label: string; ok: boolean; detail: string }> = [];
      const briefingChunks: string[] = [];

      try {
        const current = workspaceRef.current;
        const activeToken = tokenRef.current;

        for (const step of automation.steps) {
          try {
            if (step.action === 'calendar_summary') {
              if (!activeToken) {
                stepResults.push({
                  label: step.label,
                  ok: true,
                  detail: 'Google Calendar not signed in — skipped live calendar lookup.',
                });
              } else {
                const events = await fetchCalendarEvents(activeToken, 6);
                setCalendarEvents(events);
                const detail =
                  events.length > 0
                    ? `${events.length} upcoming event(s): ${events.slice(0, 3).map((e) => e.summary).join(', ')}.`
                    : 'No upcoming calendar events found.';
                stepResults.push({ label: step.label, ok: true, detail });
                briefingChunks.push(`Calendar: ${detail}`);
              }
            } else if (step.action === 'gmail_summary') {
              if (!activeToken) {
                stepResults.push({
                  label: step.label,
                  ok: true,
                  detail: 'Gmail not signed in — skipped live inbox scan.',
                });
              } else {
                const msgs = await fetchGmailMessages(activeToken, 'is:unread', 6);
                const detail =
                  msgs.length > 0
                    ? `${msgs.length} unread email(s), latest: "${msgs[0].subject}" from ${msgs[0].from}.`
                    : 'Inbox clear — zero unread emails.';
                stepResults.push({ label: step.label, ok: true, detail });
                briefingChunks.push(`Gmail: ${detail}`);
              }
            } else if (step.action === 'orders_check') {
              const pending = current.orders.filter((o) => o.status === 'new' || o.status === 'confirmed');
              const urgent = pending.filter((o) => o.urgency === 'urgent').length;
              const detail =
                pending.length > 0
                  ? `${pending.length} active order(s) (${urgent} urgent), latest from ${pending[0].customerName}.`
                  : 'No pending WhatsApp or production orders.';
              stepResults.push({ label: step.label, ok: true, detail });
              briefingChunks.push(`Orders: ${detail}`);
            } else if (step.action === 'reminders_check') {
              const open = current.reminders.filter((r) => !r.completed);
              const detail =
                open.length > 0
                  ? `${open.length} open task(s): ${open.slice(0, 3).map((r) => r.title).join('; ')}.`
                  : 'All reminders completed.';
              stepResults.push({ label: step.label, ok: true, detail });
              briefingChunks.push(`Tasks: ${detail}`);
            } else if (step.action === 'memory_brief') {
              const pinned = (current.memories || []).filter((m) => m.pinned).slice(0, 4);
              const detail =
                pinned.length > 0
                  ? pinned.map((m) => `[${m.category}] ${m.fact}`).join(' · ')
                  : `${(current.memories || []).length} personal memories stored (none pinned yet).`;
              stepResults.push({ label: step.label, ok: true, detail });
              briefingChunks.push(`Memory: ${detail}`);
            } else if (step.action === 'web_research') {
              const q = step.params?.query || automation.instruction;
              const res = await fetch('/api/web/browse', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ query: q, honorific: current.settings.honorific || 'sir' }),
              });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || 'Web research failed');
              const detail = String(data.answer || 'Web research complete.');
              stepResults.push({ label: step.label, ok: true, detail });
              briefingChunks.push(`Research: ${detail}`);
            } else if (step.action === 'add_reminder') {
              const title = step.params?.query || `Workflow follow-up: ${automation.name}`;
              const out = await executeLocalTool('createReminder', { title, priority: 'normal', category: 'business' });
              stepResults.push({ label: step.label, ok: true, detail: out.summary });
              briefingChunks.push(out.summary);
            } else if (step.action === 'executive_briefing') {
              const hour = new Date().getHours();
              const timeOfDay = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
              const res = await fetch('/api/briefing/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  ownerName: current.settings.ownerName,
                  honorific: current.settings.honorific,
                  businessName: current.settings.businessName,
                  habitsText: buildActiveHabitsSummary(current),
                  workspaceContext,
                  timeOfDay,
                }),
              });
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || 'Briefing failed');
              setBriefingScript(data.script);
              stepResults.push({ label: step.label, ok: true, detail: data.script });
              briefingChunks.push(data.script);
            } else if (step.action === 'spoken_summary') {
              const speech =
                briefingChunks.slice(-2).join(' ') ||
                `Workflow ${automation.name} is complete, ${current.settings.honorific || 'sir'}.`;
              await speakText(speech.slice(0, 750));
              stepResults.push({ label: step.label, ok: true, detail: 'Spoken aloud in British MOE voice.' });
            }
          } catch (stepErr) {
            stepResults.push({
              label: step.label,
              ok: false,
              detail: stepErr instanceof Error ? stepErr.message : 'Step execution error',
            });
          }
        }

        setEngineState('VERIFYING');
        const allOk = stepResults.every((r) => r.ok);
        const summaryText =
          briefingChunks.length > 0
            ? briefingChunks.join('\n')
            : `${stepResults.filter((r) => r.ok).length}/${stepResults.length} steps verified.`;

        const runLog: AutomationRunLog = {
          id: createId('run'),
          timestamp: new Date().toISOString(),
          status: allOk ? 'completed' : 'failed',
          summary: summaryText,
          stepResults,
        };

        setWorkspace((prev) => ({
          ...prev,
          automations: (prev.automations || []).map((a) =>
            a.id === automation.id
              ? {
                  ...a,
                  lastRunAt: runLog.timestamp,
                  lastOutcome: summaryText.slice(0, 140),
                  status: allOk ? (a.status === 'paused' ? 'paused' : 'active') : 'failed',
                  runHistory: [runLog, ...(a.runHistory || [])].slice(0, 15),
                }
              : a
          ),
        }));

        appendAuditRecord({
          toolName: `automation:${automation.name}`,
          description: `Executed workflow (${stepResults.length} steps)`,
          permissionLevel: 'reversible',
          status: allOk ? 'completed' : 'failed',
          inputsSummary: automation.triggerSchedule,
          outcome: summaryText.slice(0, 180),
        });

        setEngineState(allOk ? 'COMPLETED' : 'FAILED');
        showToast(
          allOk
            ? `Workflow "${automation.name}" completed (${stepResults.length} steps verified).`
            : `Workflow "${automation.name}" finished with errors — check run history.`
        );
      } finally {
        setRunningAutomationId(null);
        setTimeout(() => setEngineState('IDLE'), 2200);
      }
    },
    [appendAuditRecord, executeLocalTool, showToast, speakText, workspaceContext]
  );

  // Execute a single step from the Multi-Step Task Planner with real verification & audit logging
  const handleExecutePlanStep = useCallback(
    async (step: PlanStep): Promise<{ ok: boolean; status: PlanStep['status']; detail: string }> => {
      setEngineState('EXECUTING');
      try {
        if (!step.toolName) {
          setEngineState('COMPLETED');
          appendAuditRecord({
            toolName: 'plan_advisory_step',
            description: step.title,
            permissionLevel: 'read',
            status: 'completed',
            inputsSummary: step.rationale.slice(0, 100),
            outcome: 'Advisory step acknowledged',
          });
          setTimeout(() => setEngineState('IDLE'), 1500);
          return { ok: true, status: 'completed', detail: `Reviewed: ${step.rationale}` };
        }

        const out = await executeLocalTool(step.toolName, step.toolArgs || {});
        setEngineState('VERIFYING');
        const payloadStatus = String(out.payload?.status || '');
        const isApproval =
          payloadStatus === 'confirmation_modal_opened' ||
          payloadStatus === 'saved_locally_and_google_confirmation_opened' ||
          payloadStatus === 'dial_sheet_ready';
        const isError =
          payloadStatus === 'error' ||
          payloadStatus === 'not_connected' ||
          payloadStatus === 'missing_email' ||
          payloadStatus === 'missing_phone_number' ||
          payloadStatus === 'auth_expired';

        const finalStatus: PlanStep['status'] = isApproval
          ? 'awaiting_approval'
          : isError
            ? 'failed'
            : 'completed';

        appendAuditRecord({
          toolName: step.toolName,
          description: step.title,
          permissionLevel:
            step.actionType === 'sensitive'
              ? 'sensitive'
              : step.actionType === 'information'
                ? 'read'
                : 'reversible',
          status: isApproval ? 'awaiting_approval' : isError ? 'failed' : 'completed',
          inputsSummary: JSON.stringify(step.toolArgs || {}).slice(0, 120),
          outcome: out.summary,
        });

        setEngineState(isApproval ? 'AWAITING_APPROVAL' : isError ? 'FAILED' : 'COMPLETED');
        if (!isApproval) {
          setTimeout(() => setEngineState('IDLE'), 1800);
        }
        return { ok: !isError, status: finalStatus, detail: out.summary };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Step execution error.';
        setEngineState('FAILED');
        setTimeout(() => setEngineState('IDLE'), 2000);
        return { ok: false, status: 'failed', detail: msg };
      }
    },
    [appendAuditRecord, executeLocalTool]
  );

  // Start Jarvis Live Voice (assistant or unknown caller screener)
  const startLiveVoiceMode = useCallback(
    (mode: 'assistant' | 'screener', callerNum?: string, preferFullHud = false) => {
      stopJarvisSpeech();
      setScreeningNumber(callerNum || '');
      const isCompactViewport = typeof window !== 'undefined' && window.innerWidth < 1024;
      if (preferFullHud || isCompactViewport || hudOpen) {
        setHudOpen(true);
        setVoiceDrawerOpen(false);
      } else {
        setVoiceDrawerOpen(true);
      }
      const current = workspaceRef.current;
      liveVoice.start({
        mode,
        voiceName: current.settings.liveVoiceId || 'Charon',
        ownerName: current.settings.ownerName,
        honorific: current.settings.honorific,
        businessName: current.settings.businessName,
        habitsText: buildActiveHabitsSummary(current),
        workspaceContext,
        screenerGreeting: current.settings.screenerGreeting,
        callerNumber: callerNum,
        onToolCall: async (name, args) => {
          const out = await executeLocalTool(name, args);
          showToast(out.summary);
          return out.payload;
        },
      });
    },
    [executeLocalTool, hudOpen, liveVoice, showToast, workspaceContext]
  );

  // Finish live call screening and generate "Should You Answer?" Verdict
  const handleFinishLiveScreening = useCallback(async () => {
    setIsFinalizingScreen(true);
    const capturedTranscript = [...liveVoice.transcript];
    liveVoice.stop();
    try {
      const current = workspaceRef.current;
      const res = await fetch('/api/screener/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phoneNumber: screeningNumber || 'Unknown Caller',
          channel: 'voice_call',
          messages: capturedTranscript.map((t) => ({
            speaker: t.speaker === 'jarvis' ? 'jarvis' : 'caller',
            text: t.text,
          })),
          ownerName: current.settings.ownerName,
          honorific: current.settings.honorific,
          businessName: current.settings.businessName,
          habitsText: buildActiveHabitsSummary(current),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to summarize screened call.');

      handleAddScreened(
        {
          id: createId('scr'),
          channel: 'voice_call',
          phoneNumber: screeningNumber || 'Unknown Caller',
          isKnownContact: Boolean(findContactByPhone(current.contacts, screeningNumber)),
          claimedName: data.claimedName || 'Unidentified Caller',
          claimedOrg: data.claimedOrg || '',
          purposeSummary: data.purposeSummary || 'Live screened phone call',
          isPotentialOrder: Boolean(data.isPotentialOrder),
          recommendation: (data.recommendation as ScreeningRecommendation) || 'callback_later',
          recommendationReason: data.recommendationReason || 'Evaluated from live voice screening.',
          screeningQuestionDraft: data.screeningQuestionDraft || current.settings.screenerGreeting,
          spokenVerdict: data.spokenVerdict,
          ownerWhatsAppBrief: data.ownerWhatsAppBrief,
          conversationLog: capturedTranscript.map((t) => ({
            speaker: t.speaker === 'jarvis' ? 'jarvis' : 'caller',
            text: t.text,
            timestamp: t.timestamp,
          })),
          status: 'screened_ready',
          alertAcknowledged: false,
          createdAt: new Date().toISOString(),
        },
        data.spokenVerdict
      );
      setVoiceDrawerOpen(false);
      setHudOpen(false);
      setActiveSection('screener');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to evaluate call transcript.');
    } finally {
      setIsFinalizingScreen(false);
    }
  }, [handleAddScreened, liveVoice, screeningNumber, showToast]);

  // Play spoken J.A.R.V.I.S. executive briefing
  const handlePlayBriefing = useCallback(async () => {
    setIsGeneratingBriefing(true);
    try {
      const hour = new Date().getHours();
      const timeOfDay = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
      const current = workspaceRef.current;
      const res = await fetch('/api/briefing/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerName: current.settings.ownerName,
          honorific: current.settings.honorific,
          businessName: current.settings.businessName,
          habitsText: buildActiveHabitsSummary(current),
          workspaceContext,
          timeOfDay,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate briefing.');
      setBriefingScript(data.script);
      logSignal('play_briefing', `Requested ${timeOfDay} executive briefing`);
      await speakText(data.script);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Briefing error.');
    } finally {
      setIsGeneratingBriefing(false);
    }
  }, [logSignal, showToast, speakText, workspaceContext]);

  // Chat submit handler
  const handleSendChat = useCallback(
    async (text: string, useWebSearch: boolean) => {
      setChatError(null);
      setIsSendingChat(true);
      setEngineState('UNDERSTANDING');
      const userMsg: ChatMessage = {
        id: createId('msg'),
        role: 'user',
        text,
        timestamp: new Date().toISOString(),
      };
      setWorkspace((prev) => ({
        ...prev,
        chatHistory: [...prev.chatHistory, userMsg],
      }));

      try {
        const current = workspaceRef.current;
        const res = await fetch('/api/assistant/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            history: current.chatHistory.slice(-8).map((m) => ({ role: m.role, text: m.text })),
            useWebSearch,
            routingProfile: current.settings.routingProfile || 'balanced',
            ownerName: current.settings.ownerName,
            honorific: current.settings.honorific,
            businessName: current.settings.businessName,
            habitsText: buildActiveHabitsSummary(current),
            workspaceContext,
            gmailConnected: Boolean(tokenRef.current),
            contactsDirectory: current.contacts.slice(0, 400).map((c) => ({
              name: c.name,
              company: c.company,
              phone: c.whatsappPhone,
              email: c.email,
              stage: c.stage,
            })),
            memoriesSummary: (current.memories || []).slice(0, 60).map((m) => ({
              id: m.id,
              category: m.category,
              fact: m.fact,
              kind: m.kind,
              sensitive: m.sensitive,
              pinned: m.pinned,
            })),
            gmailSummary: gmailRef.current.slice(0, 15).map((m) => ({
              from: m.from,
              subject: m.subject,
              date: m.date,
              snippet: m.snippet,
              unread: m.unread,
            })),
            calendarSummary: calendarRef.current.slice(0, 15).map((e) => ({
              summary: e.summary,
              start: e.start,
              end: e.end,
              location: e.location,
            })),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Assistant request failed.');

        const toolSummaries: string[] = [];
        const readOnlyChatTools = new Set(['lookupContact', 'searchGmail', 'listCalendarEvents', 'searchMemory']);
        if (Array.isArray(data.toolCalls) && data.toolCalls.length > 0) {
          setEngineState('EXECUTING');
          for (const call of data.toolCalls) {
            if (readOnlyChatTools.has(call.name)) {
              appendAuditRecord({
                toolName: call.name,
                description: `Read query from command console`,
                permissionLevel: 'read',
                status: 'completed',
                inputsSummary: JSON.stringify(call.arguments ?? {}).slice(0, 100),
                outcome: 'Context retrieved for response',
              });
              continue;
            }
            const out = await executeLocalTool(call.name, call.arguments ?? {});
            toolSummaries.push(out.summary);
          }
          setEngineState('VERIFYING');
        }

        const aiMsg: ChatMessage = {
          id: createId('msg'),
          role: 'assistant',
          text: data.reply,
          timestamp: new Date().toISOString(),
          sources: Array.isArray(data.sources) ? data.sources : undefined,
          toolActions: toolSummaries.length > 0 ? toolSummaries : undefined,
        };
        setWorkspace((prev) => ({
          ...prev,
          chatHistory: [...prev.chatHistory, aiMsg],
        }));
        setEngineState('COMPLETED');
        setTimeout(() => setEngineState('IDLE'), 1600);
      } catch (err) {
        setChatError(err instanceof Error ? err.message : 'Unable to reach MOE.');
        setEngineState('FAILED');
        setTimeout(() => setEngineState('IDLE'), 2200);
      } finally {
        setIsSendingChat(false);
      }
    },
    [appendAuditRecord, executeLocalTool, workspaceContext]
  );

  // Distill local behavioral signals into Habit Rules & Proactive Suggestions
  const handleDistillHabits = useCallback(async () => {
    setIsDistillingHabits(true);
    try {
      const current = workspaceRef.current;
      const res = await fetch('/api/habits/distill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          signals: current.signals.slice(0, 60),
          existingHabits: current.habits.map((h) => ({ category: h.category, rule: h.rule })),
          currentHour: new Date().getHours(),
          workspaceSummary: workspaceContext,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Habit analysis failed.');

      const validCats: HabitCategory[] = ['communication', 'schedule', 'business', 'screening', 'personal'];
      const newHabits: LearnedHabit[] = (data.newHabits ?? []).map((h: any) => ({
        id: createId('hab'),
        category: validCats.includes(h.category) ? h.category : 'business',
        rule: String(h.rule || ''),
        source: 'observed',
        evidence: String(h.evidence || 'Observed from local activity'),
        active: true,
        pinned: false,
        usageCount: 0,
        updatedAt: new Date().toISOString(),
      })).filter((h: LearnedHabit) => h.rule.length > 3);

      const suggestions: ProactiveSuggestion[] = (data.proactiveSuggestions ?? []).map((s: any) => ({
        id: createId('sug'),
        title: String(s.title || 'Suggested Action'),
        detail: String(s.detail || ''),
        actionType: s.actionType || 'navigate',
        actionTarget: s.actionTarget || 'command',
        actionLabel: String(s.actionLabel || 'Open'),
      }));

      setWorkspace((prev) => ({
        ...prev,
        habits: [...newHabits, ...prev.habits],
        proactiveSuggestions: suggestions,
      }));
      showToast(
        newHabits.length > 0
          ? `Learned ${newHabits.length} new habit rule(s) strictly on this device.`
          : 'Updated proactive routine suggestions from your local activity.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to distill habits.');
    } finally {
      setIsDistillingHabits(false);
    }
  }, [showToast, workspaceContext]);

  // Multimodal file scan (receipt, business card, WhatsApp screenshot, note)
  const handleScanFile = useCallback(
    async (file: File): Promise<string> => {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
        reader.onerror = () => reject(new Error('Failed to read file.'));
        reader.readAsDataURL(file);
      });

      const current = workspaceRef.current;
      const res = await fetch('/api/scan/document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: file.type || 'image/png',
          hint: 'auto',
          currency: current.settings.currency,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Document scan failed.');

      if (data.documentType === 'receipt' && data.expense) {
        const exp: ExpenseRecord = {
          id: createId('exp'),
          vendor: data.expense.vendor || 'Scanned Receipt',
          category: data.expense.category || 'Supplies',
          amount: Number(data.expense.amount) || 0,
          currency: current.settings.currency,
          date: data.expense.date || new Date().toISOString().slice(0, 10),
          notes: data.expense.notes || data.summary || '',
          scannedFromReceipt: true,
          createdAt: new Date().toISOString(),
        };
        setWorkspace((prev) => ({ ...prev, expenses: [exp, ...prev.expenses] }));
        return `Logged scanned receipt to Expenses: ${exp.vendor} (${formatCurrency(exp.amount, exp.currency)}).`;
      }

      if (data.documentType === 'business_card' && data.contact) {
        const contact: CrmContact = {
          id: createId('crm'),
          name: data.contact.name || 'Scanned Contact',
          company: data.contact.company || '',
          whatsappPhone: data.contact.whatsappPhone || '',
          email: data.contact.email || '',
          stage: 'lead',
          nextFollowUpAt: '',
          notes: data.contact.notes || 'Scanned from business card',
          lastOrderTotal: 0,
          createdAt: new Date().toISOString(),
        };
        setWorkspace((prev) => ({ ...prev, contacts: [contact, ...prev.contacts] }));
        return `Added ${contact.name} from business card to Business CRM.`;
      }

      if (data.documentType === 'whatsapp_order' && data.order) {
        const items = Array.isArray(data.order.items) && data.order.items.length > 0
          ? data.order.items
          : [{ name: 'Order from screenshot', qty: 1, unitPrice: Number(data.order.estimatedTotal) || 0 }];
        handleOrderDetected({
          id: createId('ord'),
          source: 'whatsapp_screenshot',
          customerName: data.order.customerName || 'WhatsApp Customer',
          phone: data.order.phone || '',
          items,
          estimatedTotal: Number(data.order.estimatedTotal) || 0,
          currency: current.settings.currency,
          deliveryNotes: data.order.deliveryNotes || '',
          urgency: 'normal',
          status: 'new',
          rawMessage: data.summary || 'Extracted from WhatsApp screenshot',
          alertAcknowledged: false,
          createdAt: new Date().toISOString(),
        });
        return `Detected WhatsApp order from ${data.order.customerName || 'customer'} and fired alert.`;
      }

      const note: VaultNote = {
        id: createId('note'),
        title: data.note?.title || file.name,
        folder: 'Personal',
        content: data.note?.content || data.summary || 'Scanned document',
        updatedAt: new Date().toISOString(),
      };
      setWorkspace((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
      return `Saved scanned document "${note.title}" to Knowledge Vault.`;
    },
    [handleOrderDetected]
  );

  // Voice memo audio transcription
  const handleTranscribeVoiceMemo = useCallback(async (blob: Blob): Promise<string> => {
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
      reader.onerror = () => reject(new Error('Failed to encode audio memo.'));
      reader.readAsDataURL(blob);
    });
    const res = await fetch('/api/audio/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64: base64, mimeType: blob.type || 'audio/webm' }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Voice memo transcription failed.');

    const createdTasks: ReminderTask[] = (data.actionItems ?? []).map((it: any) => ({
      id: createId('rem'),
      title: String(it.title || 'Voice Memo Task'),
      notes: `From voice memo: ${data.summary || ''}`,
      dueAt: '',
      priority: it.priority === 'high' ? 'high' : 'normal',
      category: it.category === 'personal' ? 'personal' : 'business',
      completed: false,
      notified: false,
      createdAt: new Date().toISOString(),
    }));

    const note: VaultNote = {
      id: createId('note'),
      title: `Voice Memo · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      folder: 'Personal',
      content: `${data.summary || ''}\n\nTranscript:\n${data.transcript || ''}`,
      updatedAt: new Date().toISOString(),
    };

    setWorkspace((prev) => ({
      ...prev,
      notes: [note, ...prev.notes],
      reminders: [...createdTasks, ...prev.reminders],
    }));

    return `Transcribed voice memo, saved to Vault, and added ${createdTasks.length} action item(s).`;
  }, []);

  const handleRunSuggestion = useCallback(
    (s: ProactiveSuggestion) => {
      if (s.actionType === 'briefing') {
        handlePlayBriefing();
      } else if (s.actionType === 'voice') {
        startLiveVoiceMode('assistant');
      } else if (s.actionType === 'screen') {
        setActiveSection('screener');
      } else {
        const valid: WorkspaceSection[] = [
          'command',
          'screener',
          'orders',
          'studio',
          'communications',
          'schedule',
          'crm',
          'vault',
          'habits',
          'finance',
          'privacy',
        ];
        if (valid.includes(s.actionTarget as WorkspaceSection)) {
          setActiveSection(s.actionTarget as WorkspaceSection);
        }
      }
    },
    [handlePlayBriefing, startLiveVoiceMode]
  );

  // Handle iPhone Action Button / Apple Shortcuts Automations / PWA Share Target (?action=... or ?share_text=...)
  const deepLinkHandledRef = useRef(false);
  useEffect(() => {
    if (isCheckingAuth || deepLinkHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    const shareTitle = params.get('share_title');
    const shareText = params.get('share_text');
    const shareUrl = params.get('share_url');
    if (!action && !shareTitle && !shareText && !shareUrl) return;
    deepLinkHandledRef.current = true;

    // Bypass sign-in gate into local-only mode so iPhone Action Button / Shortcuts launch immediately
    if (needsAuth && !localOnlyMode) {
      setLocalOnlyMode(true);
    }

    if (shareTitle || shareText || shareUrl) {
      const detail = [shareText, shareUrl].filter(Boolean).join(' · ');
      handleAddIphoneEvent({
        type: 'share',
        source: 'iOS Share Sheet',
        title: shareTitle || 'Shared from iPhone',
        detail: detail || 'Shared item received',
      });
      setActiveSection('command');
    } else if (action === 'iphone_event') {
      const rawType = (params.get('type') || 'shortcut').toLowerCase();
      const validTypes: IphoneActivityEventType[] = [
        'message',
        'call',
        'location',
        'carplay',
        'share',
        'shortcut',
        'system',
      ];
      const eventType: IphoneActivityEventType = validTypes.includes(rawType as IphoneActivityEventType)
        ? (rawType as IphoneActivityEventType)
        : 'shortcut';
      const from = params.get('from') || '';
      const rawTitle = params.get('title') || (from ? `${eventType === 'call' ? 'Call' : 'Message'} from ${from}` : 'iPhone Automation Update');
      const rawText = params.get('text') || '';
      handleAddIphoneEvent({
        type: eventType,
        source: from ? `iPhone · ${from}` : 'Apple Shortcuts Automation',
        title: rawTitle,
        detail: rawText,
      });
      if (eventType === 'carplay') {
        setHudOpen(true);
      } else {
        setActiveSection('command');
      }
      if (workspaceRef.current.settings.spokenAlertsEnabled) {
        const honorific = workspaceRef.current.settings.honorific || 'sir';
        speakText(`iPhone update logged, ${honorific}. ${rawTitle}${rawText ? `. ${rawText.slice(0, 120)}` : ''}`);
      }
    } else if (action === 'run_automation') {
      const targetId = params.get('id');
      setActiveSection('automations');
      const target = (workspaceRef.current.automations || []).find((a) => a.id === targetId);
      if (target) {
        void handleRunAutomation(target);
      } else {
        showToast('Automation workflow not found in local vault.');
      }
    } else if (action === 'memory') {
      setActiveSection('memory');
    } else if (action === 'automations') {
      setActiveSection('automations');
    } else if (action === 'intelligence') {
      setActiveSection('intelligence');
    } else if (action === 'hud') {
      setHudOpen(true);
    } else if (action === 'voice') {
      startLiveVoiceMode('assistant', undefined, true);
    } else if (action === 'screen') {
      setActiveSection('screener');
      startLiveVoiceMode('screener', 'Unknown Caller', true);
    } else if (action === 'orders') {
      setActiveSection('orders');
    } else if (action === 'studio') {
      setActiveSection('studio');
    } else if (action === 'crm') {
      setActiveSection('crm');
    } else if (action === 'briefing') {
      setActiveSection('command');
      handlePlayBriefing();
    }

    // Clean query string without reloading
    const cleanUrl = window.location.pathname;
    window.history.replaceState({}, '', cleanUrl);
  }, [
    handleAddIphoneEvent,
    handlePlayBriefing,
    handleRunAutomation,
    isCheckingAuth,
    localOnlyMode,
    needsAuth,
    showToast,
    speakText,
    startLiveVoiceMode,
  ]);

  // Unacknowledged alerts across Orders + Screened Callers
  const unackOrders = workspace.orders.filter((o) => !o.alertAcknowledged && o.status === 'new');
  const unackScreened = workspace.screened.filter(
    (s) => !s.alertAcknowledged && (s.status === 'screened_ready' || s.status === 'awaiting_identity')
  );
  const totalUnreadAlerts = unackOrders.length + unackScreened.length;

  // Loading auth state spinner
  if (isCheckingAuth) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center ios-wallpaper text-[#F5F7FA] px-4 pt-safe pb-safe">
        <div className="ios-glass-strong rounded-[32px] px-8 py-7 text-center space-y-3.5">
          <MoeMemojiAvatar sizeClass="h-16 w-16 mx-auto" />
          <div className="mx-auto h-5 w-5 animate-spin rounded-full border-2 border-[#0A84FF] border-t-transparent" />
          <p className="text-[13px] font-medium text-white/75">Opening M.O.E.…</p>
        </div>
      </div>
    );
  }

  // Signed-out connect gate (official Sign in with Google button + Local-Only Privacy Mode)
  if (needsAuth && !localOnlyMode) {
    return (
      <SignedOutLanding
        onSignIn={handleLogin}
        onContinueLocal={() => setLocalOnlyMode(true)}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeSection) ?? NAV_ITEMS[0];

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden ios-wallpaper text-[#F5F7FA]">
      {/* Floating Apple Liquid Glass Sidebar (Desktop) */}
      <aside className="no-print hidden lg:flex w-64 shrink-0 flex-col m-3 mr-0 rounded-[28px] ios-glass overflow-hidden">
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <MoeMemojiAvatar sizeClass="h-9 w-9" />
            <span className="font-display text-[17px] font-semibold tracking-[-0.02em] text-white">M.O.E.</span>
          </div>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="ios-glass-btn inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px] text-white/80"
            title="Open Spotlight (Cmd+K)"
          >
            <Search className="h-3 w-3 text-[#5AC8FA]" />
            ⌘K
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            const count =
              item.id === 'orders'
                ? unackOrders.length
                : item.id === 'screener'
                  ? unackScreened.length
                  : 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-[13px] font-medium transition-all ${
                  active
                    ? 'bg-white/14 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24)]'
                    : 'text-slate-300/80 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <Icon className={`h-4 w-4 ${active ? 'text-[#5AC8FA]' : 'text-slate-400'}`} />
                  {item.label}
                </span>
                {count > 0 && (
                  <span className="font-mono text-xs font-semibold tabular-nums text-[#FF9F0A]">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-3.5 text-xs space-y-2.5">
          <PWAInstallButton />
          {user ? (
            <div className="ios-glass-inset rounded-2xl px-3.5 py-2.5 space-y-0.5">
              <p className="truncate font-medium text-white">{user.displayName || user.email}</p>
              <p className="text-[11px] text-[#30D158]">Workspace &amp; Cloud Sync</p>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleLogin}
              className="ios-glass-btn w-full rounded-2xl px-3.5 py-2.5 text-left text-xs text-slate-200"
            >
              <span className="block font-semibold text-white">Local-Only Privacy</span>
              <span className="text-[11px] text-[#5AC8FA]">Connect Google Workspace →</span>
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Liquid Glass Slide-Over Sheet */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-md lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        >
          <div
            className="flex h-full w-72 max-w-[84vw] flex-col rounded-r-[32px] ios-glass-strong overflow-hidden pt-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <MoeMemojiAvatar sizeClass="h-9 w-9" />
                <span className="font-display text-[17px] font-semibold tracking-[-0.02em] text-white">M.O.E.</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="ios-glass-btn flex h-10 w-10 items-center justify-center rounded-full text-slate-200"
                aria-label="Close navigation"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                const count =
                  item.id === 'orders'
                    ? unackOrders.length
                    : item.id === 'screener'
                      ? unackScreened.length
                      : 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                      active
                        ? 'bg-white/14 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.24)]'
                        : 'text-slate-300/85 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className={`h-4 w-4 ${active ? 'text-[#5AC8FA]' : 'text-slate-400'}`} />
                      {item.label}
                    </span>
                    {count > 0 && (
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#FF9F0A]">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-white/10 p-4 pb-safe">
              <PWAInstallButton />
            </div>
          </div>
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Apple Liquid Glass Header with Interactive Memoji Dynamic Island */}
        <div className="no-print pt-safe px-2.5 sm:px-3 lg:px-4 pt-2 lg:pt-3 shrink-0">
          <header className="flex h-[54px] lg:h-[58px] items-center justify-between gap-1.5 sm:gap-2 rounded-[24px] ios-glass-capsule px-2 sm:px-3 lg:px-4">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileNavOpen(true)}
                className="ios-glass-btn min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-white/90 lg:hidden shrink-0"
                aria-label="Open navigation"
              >
                <Menu className="h-[18px] w-[18px]" />
              </button>
              <h1 className="truncate font-display text-[15px] lg:text-[16px] font-semibold tracking-[-0.015em] text-white">
                {activeNavMeta.label}
              </h1>
            </div>

            {/* Center Dynamic Island — Tap to open 3D Memoji Live Stage */}
            <button
              type="button"
              onClick={() => {
                setVoiceDrawerOpen(false);
                setHudOpen(true);
              }}
              className="ios-dynamic-island inline-flex min-h-[38px] items-center gap-2 rounded-full pl-1.5 pr-3 sm:pr-3.5 py-1 text-xs font-semibold text-white transition-transform hover:scale-[1.02] active:scale-[0.97] whitespace-nowrap shrink-0"
              title="Launch M.O.E. Live Memoji Stage"
            >
              <span
                className={`rounded-full p-[1.5px] ${
                  liveVoice.status === 'live' ? 'apple-siri-ring' : 'bg-white/15'
                }`}
              >
                <MoeMemojiAvatar sizeClass="h-6 w-6" />
              </span>
              <span className="font-display tracking-[0.12em] text-[11px] font-semibold">M.O.E.</span>
              {liveVoice.status === 'live' ? (
                <span className="text-[11px] font-medium text-[#30D158]">Live</span>
              ) : (
                <span className="hidden sm:inline text-[11px] font-normal text-white/50">Live</span>
              )}
            </button>

            <div className="flex items-center gap-1.5 lg:gap-2 shrink-0">
              <div className="hidden sm:block">
                <PWAInstallButton compact shortLabel />
              </div>

              <button
                type="button"
                onClick={() => setCameraVisionOpen(true)}
                className="ios-glass-btn inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-full px-2.5 lg:px-3.5 py-1.5 text-xs font-medium text-white/90 whitespace-nowrap"
                title="MOE Camera Vision — Look at fabric, print, sketch or receipt"
                aria-label="Open Camera Vision"
              >
                <Camera className="h-[15px] w-[15px] text-[#5AC8FA]" />
                <span className="hidden md:inline">Vision</span>
              </button>

              {totalUnreadAlerts > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveSection(unackOrders.length > 0 ? 'orders' : 'screener')}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-full border border-[#FF9F0A]/45 bg-[#FF9F0A]/18 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-[#FFD60A] hover:bg-[#FF9F0A]/28 whitespace-nowrap"
                  aria-label="View unread alerts"
                >
                  <Bell className="h-3.5 w-3.5" />
                  <span className="font-mono tabular-nums">{totalUnreadAlerts}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => startLiveVoiceMode('assistant')}
                className="ios-primary-btn hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap"
              >
                <Mic className="h-3.5 w-3.5" />
                {liveVoice.status === 'live' ? 'Voice Live' : 'Speak'}
              </button>
            </div>
          </header>
        </div>

        {/* iOS 28 Live Activity Banner for Incoming Orders & Screened Callers */}
        {(unackOrders.length > 0 || unackScreened.length > 0) && (
          <div className="no-print mx-2.5 lg:mx-4 mt-2 rounded-[20px] ios-glass border-[#FF9F0A]/35 px-4 py-2.5">
            {unackOrders.length > 0 ? (
              <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 text-xs">
                <div className="flex items-center gap-2.5 text-amber-100">
                  <ShoppingBag className="h-4 w-4 shrink-0 text-[#FF9F0A]" />
                  <span>
                    <strong>New WhatsApp Order:</strong> {unackOrders[0].customerName} ·{' '}
                    {unackOrders[0].items.map((i) => `${i.qty}× ${i.name}`).join(', ')} ·{' '}
                    <span className="font-mono tabular-nums text-white">
                      {formatCurrency(unackOrders[0].estimatedTotal, unackOrders[0].currency)}
                    </span>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={buildWhatsAppLink(
                      workspace.settings.alertWhatsAppNumber,
                      unackOrders[0].suggestedOwnerAlert ||
                        `NEW ORDER: ${unackOrders[0].customerName} — ${unackOrders[0].items.map((i) => `${i.qty}x ${i.name}`).join(', ')}`
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-full bg-[#FF9F0A] px-3 py-1 font-semibold text-slate-950 hover:brightness-110 whitespace-nowrap"
                  >
                    Notify WhatsApp
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSection('orders');
                      setWorkspace((prev) => ({
                        ...prev,
                        orders: prev.orders.map((o) =>
                          o.id === unackOrders[0].id ? { ...o, alertAcknowledged: true } : o
                        ),
                      }));
                    }}
                    className="ios-glass-btn rounded-full px-3 py-1 font-medium text-amber-100 whitespace-nowrap"
                  >
                    View Order
                  </button>
                </div>
              </div>
            ) : (
              <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 text-xs">
                <div className="flex items-center gap-2.5 text-amber-100">
                  <PhoneIncoming className="h-4 w-4 shrink-0 text-[#FF9F0A]" />
                  <span>
                    <strong>Unknown Number Screened:</strong> {unackScreened[0].claimedName} (
                    <span className="font-mono tabular-nums">{unackScreened[0].phoneNumber}</span>) ·{' '}
                    {unackScreened[0].purposeSummary}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSection('screener');
                    setWorkspace((prev) => ({
                      ...prev,
                      screened: prev.screened.map((s) =>
                        s.id === unackScreened[0].id ? { ...s, alertAcknowledged: true } : s
                      ),
                    }));
                  }}
                  className="rounded-full bg-[#FF9F0A] px-3 py-1 font-semibold text-slate-950 hover:brightness-110 whitespace-nowrap"
                >
                  Review Verdict
                </button>
              </div>
            )}
          </div>
        )}

        {/* Scrollable Workspace Content (harmonized Apple Liquid Glass + safe clearance for floating dock) */}
        <main className="ios28-workspace flex-1 overflow-y-auto overflow-x-hidden px-3 sm:px-4 pt-3.5 pb-28 lg:px-5 lg:py-5 px-safe">
          <div className="mx-auto max-w-7xl">
            {activeSection === 'command' && (
              <CommandDeckView
                workspace={workspace}
                jarvisState={jarvisState}
                briefingScript={briefingScript}
                isGeneratingBriefing={isGeneratingBriefing}
                isSpeakingAudio={isSpeakingAudio}
                onPlayBriefing={handlePlayBriefing}
                onStopSpeech={() => {
                  stopJarvisSpeech();
                  setIsSpeakingAudio(false);
                }}
                onSpeakText={speakText}
                onStartLiveVoice={() => startLiveVoiceMode('assistant')}
                onStartQuickScreen={() => {
                  setActiveSection('screener');
                  startLiveVoiceMode('screener', 'Unknown Caller');
                }}
                onSendChat={handleSendChat}
                onClearChat={() => setWorkspace((prev) => ({ ...prev, chatHistory: [] }))}
                isSendingChat={isSendingChat}
                chatError={chatError}
                onScanFile={handleScanFile}
                onTranscribeVoiceMemo={handleTranscribeVoiceMemo}
                onNavigate={setActiveSection}
                onRunSuggestion={handleRunSuggestion}
                onDistillHabits={handleDistillHabits}
                isDistillingHabits={isDistillingHabits}
              />
            )}

            {activeSection === 'production' && (
              <ProductionPipelineView
                orders={workspace.orders}
                settings={workspace.settings}
                onAddOrder={(order) => {
                  setWorkspace((prev) => ({ ...prev, orders: [order, ...prev.orders] }));
                  showToast(`Added production batch for ${order.customerName}.`);
                }}
                onUpdateOrder={(id, patch) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    orders: prev.orders.map((o) => (o.id === id ? { ...o, ...patch } : o)),
                  }))
                }
                onLogSignal={logSignal}
              />
            )}

            {activeSection === 'meetings' && (
              <MeetingNotesView
                meetings={workspace.meetings || []}
                settings={workspace.settings}
                onAddMeeting={(meeting: MeetingNoteRecord) => {
                  setWorkspace((prev) => ({
                    ...prev,
                    meetings: [meeting, ...(prev.meetings || [])],
                  }));
                  showToast(`Saved meeting note: ${meeting.title}`);
                }}
                onMarkApplied={(id) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    meetings: (prev.meetings || []).map((m) =>
                      m.id === id ? { ...m, appliedToVault: true } : m
                    ),
                  }))
                }
                onDeleteMeeting={(id) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    meetings: (prev.meetings || []).filter((m) => m.id !== id),
                  }))
                }
                onAddReminder={(task) =>
                  setWorkspace((prev) => ({ ...prev, reminders: [task, ...prev.reminders] }))
                }
                onAddMemory={(mem) =>
                  setWorkspace((prev) => ({ ...prev, memories: [mem, ...(prev.memories || [])] }))
                }
                onAddOrder={(order) => handleOrderDetected(order)}
                onLogSignal={logSignal}
              />
            )}

            {activeSection === 'intelligence' && (
              <IntelligenceHubView
                honorific={workspace.settings.honorific || 'sir'}
                routingProfile={workspace.settings.routingProfile || 'balanced'}
                workspaceContext={workspaceContext}
                iphoneContext={iphoneContext}
                onRequestLocation={async () => {
                  const res = await requestLocation();
                  if (res.ok && res.label) {
                    handleAddIphoneEvent({
                      type: 'location',
                      source: 'iPhone GPS',
                      title: 'GPS Location Shared',
                      detail: res.label,
                    });
                  }
                }}
                onExecutePlanStep={handleExecutePlanStep}
                onSaveToVault={(title, folder, content) => {
                  const note: VaultNote = {
                    id: createId('note'),
                    title,
                    folder,
                    content,
                    updatedAt: new Date().toISOString(),
                  };
                  setWorkspace((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
                }}
                onNotify={showToast}
              />
            )}

            {activeSection === 'automations' && (
              <AutomationsView
                automations={workspace.automations || []}
                runningAutomationId={runningAutomationId}
                onAddAutomation={(auto) => {
                  const created: JarvisAutomation = {
                    ...auto,
                    id: createId('auto'),
                    runHistory: [],
                    createdAt: new Date().toISOString(),
                  };
                  setWorkspace((prev) => ({
                    ...prev,
                    automations: [created, ...(prev.automations || [])],
                  }));
                }}
                onTogglePause={(id) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    automations: (prev.automations || []).map((a) =>
                      a.id === id ? { ...a, status: a.status === 'paused' ? 'active' : 'paused' } : a
                    ),
                  }))
                }
                onDeleteAutomation={(id) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    automations: (prev.automations || []).filter((a) => a.id !== id),
                  }))
                }
                onRunAutomation={handleRunAutomation}
                onNotify={showToast}
              />
            )}

            {activeSection === 'memory' && (
              <PersonalMemoryView
                memories={workspace.memories || []}
                onAddMemory={(item) => {
                  const created: PersonalMemoryItem = {
                    ...item,
                    id: createId('mem'),
                    updatedAt: new Date().toISOString(),
                  };
                  setWorkspace((prev) => ({
                    ...prev,
                    memories: [created, ...(prev.memories || [])],
                  }));
                  appendAuditRecord({
                    toolName: 'memory_manual_add',
                    description: `Stored ${created.category} memory`,
                    permissionLevel: created.sensitive ? 'sensitive' : 'reversible',
                    status: 'completed',
                    inputsSummary: created.fact.slice(0, 100),
                    outcome: `Added ${created.kind} to Personal Memory`,
                  });
                  showToast('Saved to Personal Memory.');
                }}
                onUpdateMemory={(id, patch) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    memories: (prev.memories || []).map((m) =>
                      m.id === id ? { ...m, ...patch, updatedAt: new Date().toISOString() } : m
                    ),
                  }))
                }
                onDeleteMemory={(id) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    memories: (prev.memories || []).filter((m) => m.id !== id),
                  }))
                }
                onRequestConfirm={setConfirmAction}
                onNotify={showToast}
              />
            )}

            {activeSection === 'screener' && (
              <UnknownScreenerView
                screened={workspace.screened}
                contacts={workspace.contacts}
                settings={workspace.settings}
                habitsText={habitsText}
                onAddScreened={handleAddScreened}
                onUpdateScreened={(id, patch) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    screened: prev.screened.map((s) => (s.id === id ? { ...s, ...patch } : s)),
                  }))
                }
                onDeleteScreened={(id) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    screened: prev.screened.filter((s) => s.id !== id),
                  }))
                }
                onSaveContact={(contact) => {
                  const created: CrmContact = {
                    ...contact,
                    id: createId('crm'),
                    createdAt: new Date().toISOString(),
                  };
                  setWorkspace((prev) => ({ ...prev, contacts: [created, ...prev.contacts] }));
                  showToast(`Saved ${created.name} to Business CRM.`);
                }}
                onPromoteToOrder={(item) => {
                  handleOrderDetected({
                    id: createId('ord'),
                    source: 'screener_promoted',
                    customerName: item.claimedName || 'Screened Caller',
                    phone: item.phoneNumber,
                    items: [{ name: item.purposeSummary || 'Customer order request', qty: 1, unitPrice: 0 }],
                    estimatedTotal: 0,
                    currency: workspace.settings.currency,
                    deliveryNotes: '',
                    urgency: 'normal',
                    status: 'new',
                    rawMessage: item.purposeSummary,
                    alertAcknowledged: false,
                    createdAt: new Date().toISOString(),
                  });
                  setActiveSection('orders');
                }}
                onStartLiveCallScreen={(phoneNum) => startLiveVoiceMode('screener', phoneNum)}
                onSpeakText={speakText}
                onLogSignal={logSignal}
              />
            )}

            {activeSection === 'orders' && (
              <WhatsAppOrdersView
                orders={workspace.orders}
                settings={workspace.settings}
                habitsText={habitsText}
                gmailConnected={Boolean(token)}
                gmailMessages={gmailMessages}
                importedGmailIds={workspace.importedGmailIds || []}
                webhookConnected={webhookConnected}
                onOrderDetected={handleOrderDetected}
                onUpdateOrder={(id, patch) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    orders: prev.orders.map((o) => (o.id === id ? { ...o, ...patch } : o)),
                  }))
                }
                onDeleteOrder={(id) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    orders: prev.orders.filter((o) => o.id !== id),
                  }))
                }
                onSaveCustomerToCrm={(contact) => {
                  const created: CrmContact = {
                    ...contact,
                    id: createId('crm'),
                    createdAt: new Date().toISOString(),
                  };
                  setWorkspace((prev) => ({ ...prev, contacts: [created, ...prev.contacts] }));
                  showToast(`Saved ${created.name} to Business CRM.`);
                }}
                onCreateInvoiceFromOrder={(order) => {
                  const matchedContact =
                    (order.phone && findContactByPhone(workspace.contacts, order.phone)) ||
                    searchContacts(workspace.contacts, order.customerName)[0];
                  const invNum = getNextInvoiceNumber(workspace.invoices);
                  const inv: InvoiceRecord = {
                    id: createId('inv'),
                    invoiceNumber: invNum,
                    clientName: order.customerName,
                    clientPhone: order.phone,
                    clientEmail: matchedContact?.email || '',
                    items: order.items,
                    total: order.estimatedTotal,
                    currency: order.currency,
                    status: 'draft',
                    dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
                    notes: order.deliveryNotes,
                    createdAt: new Date().toISOString(),
                  };
                  setWorkspace((prev) => ({
                    ...prev,
                    invoices: [inv, ...prev.invoices],
                    orders: prev.orders.map((o) =>
                      o.id === order.id ? { ...o, status: 'invoiced', alertAcknowledged: true } : o
                    ),
                  }));
                  showToast(`Created invoice ${invNum} from ${order.customerName}'s order.`);
                  setActiveSection('finance');
                }}
                onMarkGmailImported={(ids) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    importedGmailIds: Array.from(
                      new Set([...(prev.importedGmailIds || []), ...ids])
                    ).slice(-300),
                  }))
                }
                onLogSignal={logSignal}
              />
            )}

            {activeSection === 'studio' && (
              <DesignApparelStudioView
                state={workspace}
                onSaveTechPackToVault={({ title, folder, content }) => {
                  const note: VaultNote = {
                    id: createId('note'),
                    title,
                    folder,
                    content,
                    updatedAt: new Date().toISOString(),
                  };
                  setWorkspace((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
                  showToast(`Saved "${title}" to Knowledge Vault.`);
                }}
                onCreateInvoiceFromQuote={({ clientName, clientPhone, itemName, qty, unitPrice, notes }) => {
                  const matchedContact =
                    (clientPhone && findContactByPhone(workspace.contacts, clientPhone)) ||
                    searchContacts(workspace.contacts, clientName)[0];
                  const invNum = getNextInvoiceNumber(workspace.invoices);
                  const subtotal = Number((qty * unitPrice).toFixed(2));
                  const vatIncluded = Boolean(workspace.settings.vatEnabled);
                  const vatRate = workspace.settings.vatRate ?? 15;
                  const vatAmount = vatIncluded ? Number((subtotal * (vatRate / 100)).toFixed(2)) : 0;
                  const total = Number((subtotal + vatAmount).toFixed(2));
                  const inv: InvoiceRecord = {
                    id: createId('inv'),
                    invoiceNumber: invNum,
                    clientName,
                    clientPhone,
                    clientEmail: matchedContact?.email || '',
                    items: [{ name: itemName, qty, unitPrice }],
                    subtotal,
                    vatRate: vatIncluded ? vatRate : 0,
                    vatAmount,
                    vatIncluded,
                    total,
                    currency: workspace.settings.currency,
                    status: 'draft',
                    dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
                    notes,
                    createdAt: new Date().toISOString(),
                  };
                  setWorkspace((prev) => ({ ...prev, invoices: [inv, ...prev.invoices] }));
                  showToast(`Created invoice ${invNum} for ${clientName}.`);
                  setActiveSection('finance');
                }}
                onAddSupplier={(supplier: SupplierBlankItem) => {
                  setWorkspace((prev) => ({
                    ...prev,
                    suppliers: [supplier, ...(prev.suppliers || [])],
                  }));
                  showToast(`Saved ${supplier.garmentName} (${supplier.supplierName}) to Supplier Price Book.`);
                }}
                onDeleteSupplier={(id: string) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    suppliers: (prev.suppliers || []).filter((s) => s.id !== id),
                  }))
                }
                onLogSignal={logSignal}
                onSpeakText={speakText}
              />
            )}

            {activeSection === 'communications' && (
              <CommunicationsView
                gmailConnected={Boolean(token)}
                gmailMessages={gmailMessages}
                isLoadingGmail={isLoadingGmail}
                gmailError={gmailError}
                onRefreshGmail={(q) => token && loadGmail(token, q)}
                onConnectGoogle={handleLogin}
                onSendEmailConfirmed={async (payload) => {
                  if (!token) throw new Error('Not signed in to Google Workspace.');
                  await sendGmailMessage(token, payload);
                  showToast(`Email sent to ${payload.to}`);
                }}
                onRequestConfirm={setConfirmAction}
                contacts={workspace.contacts}
                notes={workspace.notes}
                templates={workspace.templates}
                settings={workspace.settings}
                habitsText={habitsText}
                onAddTemplate={(tpl: QuickTemplate) =>
                  setWorkspace((prev) => ({ ...prev, templates: [tpl, ...prev.templates] }))
                }
                onDeleteTemplate={(id) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    templates: prev.templates.filter((t) => t.id !== id),
                  }))
                }
                onLogSignal={logSignal}
              />
            )}

            {activeSection === 'schedule' && (
              <ScheduleRemindersView
                reminders={workspace.reminders}
                onAddReminder={(task) =>
                  setWorkspace((prev) => ({ ...prev, reminders: [task, ...prev.reminders] }))
                }
                onToggleReminder={(id) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    reminders: prev.reminders.map((r) =>
                      r.id === id ? { ...r, completed: !r.completed } : r
                    ),
                  }))
                }
                onDeleteReminder={(id) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    reminders: prev.reminders.filter((r) => r.id !== id),
                  }))
                }
                calendarConnected={Boolean(token)}
                calendarEvents={calendarEvents}
                isLoadingCalendar={isLoadingCalendar}
                calendarError={calendarError}
                onRefreshCalendar={() => token && loadCalendar(token)}
                onConnectGoogle={handleLogin}
                onCreateCalendarEventConfirmed={async (ev) => {
                  if (!token) throw new Error('Not signed in to Google Workspace.');
                  const created = await createCalendarEvent(token, ev);
                  setCalendarEvents((prev) => [created, ...prev]);
                  showToast(`Scheduled "${created.summary}" on Google Calendar.`);
                }}
                onDeleteCalendarEventConfirmed={async (evId) => {
                  if (!token) throw new Error('Not signed in to Google Workspace.');
                  await deleteCalendarEvent(token, evId);
                  setCalendarEvents((prev) => prev.filter((e) => e.id !== evId));
                  showToast('Deleted event from Google Calendar.');
                }}
                onRequestConfirm={setConfirmAction}
                onLogSignal={logSignal}
              />
            )}

            {activeSection === 'crm' && (
              <CrmView
                contacts={workspace.contacts}
                currency={workspace.settings.currency}
                googleConnected={Boolean(token)}
                isSyncingGoogleContacts={isSyncingGoogleContacts}
                onSyncGoogleContacts={() => handleSyncGoogleContacts()}
                onConnectGoogle={handleLogin}
                onImportContactsBulk={handleImportContactsBulk}
                onAddContact={(c, syncToGoogle) => {
                  const created: CrmContact = {
                    ...c,
                    id: createId('crm'),
                    createdAt: new Date().toISOString(),
                  };
                  setWorkspace((prev) => ({ ...prev, contacts: [created, ...prev.contacts] }));
                  logSignal('crm_contact', `Added ${created.stage} contact: ${created.name}`);
                  if (syncToGoogle && tokenRef.current) {
                    confirmAndCreateGoogleContact(created);
                  } else {
                    showToast(`Saved ${created.name} to Phone Book.`);
                  }
                }}
                onUpdateContact={(id, patch) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    contacts: prev.contacts.map((c) => (c.id === id ? { ...c, ...patch } : c)),
                  }))
                }
                onEditContact={(contact, patch, syncToGoogle) =>
                  confirmAndUpdateContact(contact, patch, Boolean(syncToGoogle))
                }
                onDeleteContact={(id) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    contacts: prev.contacts.filter((c) => c.id !== id),
                  }))
                }
              />
            )}

            {activeSection === 'vault' && (
              <KnowledgeVaultView
                notes={workspace.notes}
                onAddNote={(note) =>
                  setWorkspace((prev) => ({ ...prev, notes: [note, ...prev.notes] }))
                }
                onUpdateNote={(id, patch) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    notes: prev.notes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
                  }))
                }
                onDeleteNote={(id) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    notes: prev.notes.filter((n) => n.id !== id),
                  }))
                }
              />
            )}

            {activeSection === 'habits' && (
              <HabitsView
                habits={workspace.habits}
                signals={workspace.signals}
                suggestions={workspace.proactiveSuggestions}
                isDistilling={isDistillingHabits}
                onDistillHabits={handleDistillHabits}
                onAddHabit={(habit) =>
                  setWorkspace((prev) => ({ ...prev, habits: [habit, ...prev.habits] }))
                }
                onUpdateHabit={(id, patch) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    habits: prev.habits.map((h) => (h.id === id ? { ...h, ...patch } : h)),
                  }))
                }
                onDeleteHabit={(id) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    habits: prev.habits.filter((h) => h.id !== id),
                  }))
                }
                onRunSuggestion={handleRunSuggestion}
              />
            )}

            {activeSection === 'finance' && (
              <FinanceView
                invoices={workspace.invoices}
                expenses={workspace.expenses}
                contacts={workspace.contacts}
                settings={workspace.settings}
                gmailConnected={Boolean(token)}
                onAddInvoice={(inv) =>
                  setWorkspace((prev) => ({ ...prev, invoices: [inv, ...prev.invoices] }))
                }
                onUpdateInvoice={(id, patch) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    invoices: prev.invoices.map((i) => (i.id === id ? { ...i, ...patch } : i)),
                  }))
                }
                onDeleteInvoice={(id) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    invoices: prev.invoices.filter((i) => i.id !== id),
                  }))
                }
                onAddExpense={(exp) =>
                  setWorkspace((prev) => ({ ...prev, expenses: [exp, ...prev.expenses] }))
                }
                onDeleteExpense={(id) =>
                  setWorkspace((prev) => ({
                    ...prev,
                    expenses: prev.expenses.filter((e) => e.id !== id),
                  }))
                }
                onSendInvoiceEmailConfirmed={async (payload) => {
                  if (!token) throw new Error('Not signed in to Google Workspace.');
                  await sendGmailMessage(token, payload);
                  showToast(`Invoice sent via Gmail to ${payload.to}`);
                }}
                onRequestConfirm={setConfirmAction}
                onLogSignal={logSignal}
              />
            )}

            {activeSection === 'privacy' && (
              <PrivacySettingsView
                workspace={workspace}
                voices={voices}
                iphoneContext={iphoneContext}
                locationLoading={locationLoading}
                locationError={locationError}
                onRequestLocation={async () => {
                  const res = await requestLocation();
                  if (res.ok && res.label) {
                    handleAddIphoneEvent({
                      type: 'location',
                      source: 'iPhone GPS',
                      title: 'GPS Location Shared',
                      detail: res.label,
                    });
                  }
                }}
                onAddIphoneEvent={handleAddIphoneEvent}
                onClearIphoneEvents={() => {
                  setWorkspace((prev) => ({ ...prev, iphoneEvents: [] }));
                  showToast('Cleared iPhone activity feed.');
                }}
                onUpdateSettings={(patch: Partial<AssistantSettings>) =>
                  setWorkspace((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }))
                }
                onImportBackup={(restored) => setWorkspace(restored)}
                onWipeLocalVault={() => setWorkspace(wipeLocalWorkspace())}
                onRequestConfirm={setConfirmAction}
                onTestVoice={(voiceId) =>
                  speakText(
                    `Good day, ${workspace.settings.honorific || 'sir'}. MOE voice systems are calibrated and entirely at your disposal.`,
                    voiceId
                  )
                }
                isTestingVoice={isSpeakingAudio}
                googleEmail={user?.email}
                onConnectGoogle={handleLogin}
                onSignOutGoogle={handleLogout}
                onClearAuditLog={() => {
                  setWorkspace((prev) => ({ ...prev, auditLog: [] }));
                  showToast('Action audit log cleared.');
                }}
                cloudSyncStatus={cloudSyncStatus}
                onSyncCloudNow={handleSyncCloudNow}
              />
            )}
          </div>
        </main>
      </div>

      {/* Full-Screen Animated J.A.R.V.I.S. iPhone Holographic HUD */}
      <JarvisPhoneHud
        isOpen={hudOpen}
        workspace={workspace}
        jarvisState={jarvisState}
        status={liveVoice.status}
        mode={liveVoice.activeMode}
        callerNumber={screeningNumber}
        voiceName={liveVoice.activeVoiceName || workspace.settings.liveVoiceId}
        isMuted={liveVoice.isMuted}
        isSpeaking={liveVoice.isSpeaking || isSpeakingAudio}
        wakeLockActive={liveVoice.wakeLockActive}
        webSources={liveVoice.webSources}
        error={liveVoice.error}
        transcript={liveVoice.transcript}
        levelRef={liveVoice.levelRef}
        getSpeechLevel={liveVoice.getSpeechLevel}
        onStartVoice={(m, num) => startLiveVoiceMode(m, num, true)}
        onToggleMute={() => liveVoice.setIsMuted((m) => !m)}
        onStopVoice={liveVoice.stop}
        onSendText={liveVoice.sendTextPrompt}
        onFinishScreening={liveVoice.activeMode === 'screener' ? handleFinishLiveScreening : undefined}
        isFinalizingScreen={isFinalizingScreen}
        onPlayBriefing={handlePlayBriefing}
        onOpenCameraVision={() => setCameraVisionOpen(true)}
        onNavigateWorkspace={(sec) => setActiveSection(sec)}
        onExecuteSuperpower={(res) => {
          if (res.addReminder) {
            const newRem: ReminderTask = {
              id: createId('rem'),
              title: res.addReminder.title,
              notes: 'Added via M.O.E. Instant Powers',
              dueAt: res.addReminder.dueAt || '',
              priority: res.addReminder.priority,
              category: 'business',
              completed: false,
              notified: false,
              createdAt: new Date().toISOString(),
            };
            setWorkspace((prev) => ({
              ...prev,
              reminders: [newRem, ...prev.reminders],
            }));
            showToast(`Reminder added: ${newRem.title}`);
          }
          if (res.addOrder) {
            const newOrd: WhatsAppOrder = {
              id: createId('ord'),
              source: 'whatsapp_paste',
              customerName: res.addOrder.customerName,
              phone: '',
              rawMessage: res.addOrder.summary,
              deliveryNotes: '',
              urgency: 'normal',
              items: [{ name: res.addOrder.summary, qty: 1, unitPrice: res.addOrder.estimatedTotal || 0 }],
              estimatedTotal: res.addOrder.estimatedTotal || 0,
              currency: workspace.settings.currency || 'ZAR',
              status: 'new',
              alertAcknowledged: false,
              createdAt: new Date().toISOString(),
            };
            setWorkspace((prev) => ({
              ...prev,
              orders: [newOrd, ...prev.orders],
            }));
            showToast(`Order logged for ${newOrd.customerName}`);
          }
        }}
        onClose={() => setHudOpen(false)}
      />

      {/* Live iPhone Camera Vision ("MOE, Look at This") */}
      <CameraVisionModal
        isOpen={cameraVisionOpen}
        honorific={workspace.settings.honorific || 'sir'}
        businessName={workspace.settings.businessName || ''}
        habitsText={habitsText}
        onSpeakText={(txt) => speakText(txt)}
        onSaveToVault={(title, content) => {
          const note: VaultNote = {
            id: createId('note'),
            title,
            folder: 'SOP',
            content,
            updatedAt: new Date().toISOString(),
          };
          setWorkspace((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
          logSignal('camera_vision_saved', `Saved camera inspection: ${title}`);
          showToast(`Saved "${title}" to Knowledge Vault.`);
        }}
        onClose={() => setCameraVisionOpen(false)}
      />

      {/* Live Jarvis Voice & Receptionist Call Screener Drawer */}
      <LiveVoiceDrawer
        isOpen={voiceDrawerOpen && !hudOpen}
        status={liveVoice.status}
        mode={liveVoice.activeMode}
        callerNumber={screeningNumber}
        voiceName={liveVoice.activeVoiceName}
        isMuted={liveVoice.isMuted}
        isSpeaking={liveVoice.isSpeaking || isSpeakingAudio}
        error={liveVoice.error}
        transcript={liveVoice.transcript}
        levelRef={liveVoice.levelRef}
        getSpeechLevel={liveVoice.getSpeechLevel}
        onToggleMute={() => liveVoice.setIsMuted((m) => !m)}
        onStop={liveVoice.stop}
        onClose={() => setVoiceDrawerOpen(false)}
        onOpenFullHud={() => {
          setVoiceDrawerOpen(false);
          setHudOpen(true);
        }}
        onSendText={liveVoice.sendTextPrompt}
        onFinishScreening={liveVoice.activeMode === 'screener' ? handleFinishLiveScreening : undefined}
        isFinalizingScreen={isFinalizingScreen}
      />

      {/* Global Command Palette (Cmd+K / Ctrl+K) */}
      <CommandPalette
        isOpen={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={setActiveSection}
        onOpenHud={() => {
          setVoiceDrawerOpen(false);
          setHudOpen(true);
        }}
        onOpenCameraVision={() => setCameraVisionOpen(true)}
        onStartVoice={() => startLiveVoiceMode('assistant')}
        onStartScreener={() => {
          setActiveSection('screener');
          startLiveVoiceMode('screener', 'Unknown Caller');
        }}
        onPlayBriefing={handlePlayBriefing}
        onAnalyzeHabits={() => {
          setActiveSection('habits');
          handleDistillHabits();
        }}
      />

      {/* Mandatory Explicit Confirmation Modal for Gmail/Calendar/Wipe Actions */}
      <ConfirmActionModal action={confirmAction} onClose={() => setConfirmAction(null)} />

      {/* Outbound Voice / Chat Direct Dialer & Messaging Sheet */}
      <CallActionModal action={pendingCallAction} onClose={() => setPendingCallAction(null)} />

      {/* Apple Liquid Glass Floating Tab Dock (Universal iPhone Safe Area) */}
      <nav
        aria-label="Mobile quick navigation"
        className="no-print fixed bottom-[max(env(safe-area-inset-bottom,0px),10px)] left-3 right-3 z-30 mx-auto max-w-md rounded-[30px] ios-glass-capsule px-2 py-1.5 lg:hidden"
      >
        <div className="grid h-[52px] grid-cols-5 items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveSection('command')}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[22px] text-[10px] font-medium transition-all active:scale-95 ${
              activeSection === 'command'
                ? 'bg-white/15 text-[#5AC8FA] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                : 'text-slate-300/80 hover:text-white'
            }`}
          >
            <Terminal className="h-[18px] w-[18px]" />
            <span>Command</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('production')}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[22px] text-[10px] font-medium transition-all active:scale-95 ${
              activeSection === 'production'
                ? 'bg-white/15 text-[#5AC8FA] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                : 'text-slate-300/80 hover:text-white'
            }`}
          >
            <Factory className="h-[18px] w-[18px]" />
            <span>Floor</span>
          </button>

          <button
            type="button"
            onClick={() => startLiveVoiceMode('assistant')}
            aria-label="Speak with MOE"
            className="flex flex-col items-center justify-center -mt-3.5"
          >
            <span
              className={`flex h-12 w-12 items-center justify-center rounded-full transition-transform active:scale-95 ${
                liveVoice.status === 'live'
                  ? 'bg-gradient-to-b from-[#FFD60A] to-[#FF9F0A] text-slate-950 shadow-[0_6px_22px_rgba(255,159,10,0.5)] ring-2 ring-white/40'
                  : 'ios-primary-btn text-white ring-2 ring-white/25'
              }`}
            >
              <Mic className="h-5 w-5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('studio')}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[22px] text-[10px] font-medium transition-all active:scale-95 ${
              activeSection === 'studio'
                ? 'bg-white/15 text-[#5AC8FA] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                : 'text-slate-300/80 hover:text-white'
            }`}
          >
            <Shirt className="h-[18px] w-[18px]" />
            <span>Studio</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('orders')}
            className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-[22px] text-[10px] font-medium transition-all active:scale-95 ${
              activeSection === 'orders'
                ? 'bg-white/15 text-[#5AC8FA] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                : 'text-slate-300/80 hover:text-white'
            }`}
          >
            <ShoppingBag className="h-[18px] w-[18px]" />
            <span>Orders</span>
            {unackOrders.length > 0 && (
              <span className="absolute right-2 top-1 font-mono text-[10px] font-bold tabular-nums text-[#FF9F0A]">
                {unackOrders.length}
              </span>
            )}
          </button>
        </div>
      </nav>

      {/* Offline Status Indicator */}
      <OfflineIndicator />

      {/* Apple Dynamic Island Drop-In Notification */}
      {toast && (
        <div className="no-print fixed top-[max(env(safe-area-inset-top,0px),14px)] left-1/2 z-50 max-w-[90vw] -translate-x-1/2 truncate rounded-full ios-dynamic-island px-5 py-2.5 text-xs font-medium text-white">
          {toast}
        </div>
      )}
    </div>
  );
}
