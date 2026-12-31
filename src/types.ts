export type WorkspaceSection =
  | 'command'
  | 'memory'
  | 'automations'
  | 'intelligence'
  | 'screener'
  | 'orders'
  | 'production'
  | 'studio'
  | 'meetings'
  | 'communications'
  | 'schedule'
  | 'crm'
  | 'vault'
  | 'habits'
  | 'finance'
  | 'privacy';

export type JarvisEngineState =
  | 'IDLE'
  | 'LISTENING'
  | 'UNDERSTANDING'
  | 'PLANNING'
  | 'AWAITING_APPROVAL'
  | 'EXECUTING'
  | 'VERIFYING'
  | 'COMPLETED'
  | 'FAILED';

export type ModelRoutingProfile = 'balanced' | 'deep_reasoning' | 'fast_low_latency';

export type MemoryCategory =
  | 'personal'
  | 'contacts'
  | 'business'
  | 'projects'
  | 'goals'
  | 'dates'
  | 'preferences'
  | 'travel'
  | 'decisions'
  | 'instructions';

export interface PersonalMemoryItem {
  id: string;
  category: MemoryCategory;
  fact: string;
  kind: 'fact' | 'assumption';
  source: 'user_stated' | 'conversation' | 'imported';
  sensitive: boolean;
  conflictNote?: string;
  pinned: boolean;
  updatedAt: string;
}

export type AutomationTriggerType =
  | 'schedule'
  | 'recurring'
  | 'location'
  | 'calendar'
  | 'notification'
  | 'manual';

export type AutomationStepAction =
  | 'calendar_summary'
  | 'gmail_summary'
  | 'orders_check'
  | 'reminders_check'
  | 'memory_brief'
  | 'web_research'
  | 'executive_briefing'
  | 'spoken_summary'
  | 'add_reminder';

export interface AutomationStep {
  id: string;
  label: string;
  action: AutomationStepAction;
  params?: Record<string, string>;
  requiresPermission?: string;
}

export interface AutomationRunLog {
  id: string;
  timestamp: string;
  status: 'completed' | 'failed';
  summary: string;
  stepResults: Array<{ label: string; ok: boolean; detail: string }>;
}

export interface JarvisAutomation {
  id: string;
  name: string;
  instruction: string;
  triggerType: AutomationTriggerType;
  triggerSchedule: string;
  condition?: string;
  status: 'active' | 'paused' | 'completed' | 'failed';
  steps: AutomationStep[];
  lastRunAt?: string;
  lastOutcome?: string;
  runHistory: AutomationRunLog[];
  createdAt: string;
}

export interface PlanStep {
  id: string;
  title: string;
  rationale: string;
  actionType: 'information' | 'draft' | 'reversible' | 'sensitive';
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  status: 'pending' | 'awaiting_approval' | 'executing' | 'completed' | 'failed';
  result?: string;
}

export interface ExecutionPlan {
  id: string;
  goal: string;
  summary: string;
  missingInfo: string[];
  riskLevel: 'low' | 'medium' | 'high';
  steps: PlanStep[];
  createdAt: string;
}

export interface AuditRecord {
  id: string;
  toolName: string;
  description: string;
  permissionLevel: 'read' | 'reversible' | 'sensitive';
  status: 'completed' | 'awaiting_approval' | 'failed';
  inputsSummary: string;
  outcome: string;
  timestamp: string;
}

export type OrderStatus = 'new' | 'confirmed' | 'invoiced' | 'fulfilled';
export type OrderUrgency = 'urgent' | 'normal' | 'low';

export interface OrderItem {
  name: string;
  qty: number;
  unitPrice: number;
}

export type ProductionStage =
  | 'artwork_pending'
  | 'mockup_approved'
  | 'sampling'
  | 'in_production'
  | 'qc'
  | 'dispatched';

export interface ApparelSpecs {
  garmentType?: string;
  fabricGsm?: string;
  colorway?: string;
  printMethod?: string;
  sizeBreakdown?: Record<string, number>;
  productionStage?: ProductionStage;
  targetDispatchDate?: string;
  totalUnits?: number;
}

export interface WhatsAppOrder {
  id: string;
  source: 'whatsapp_paste' | 'whatsapp_screenshot' | 'whatsapp_webhook' | 'gmail_scan' | 'screener_promoted';
  customerName: string;
  phone: string;
  items: OrderItem[];
  estimatedTotal: number;
  currency: string;
  deliveryNotes: string;
  urgency: OrderUrgency;
  status: OrderStatus;
  rawMessage: string;
  suggestedCustomerReply?: string;
  suggestedOwnerAlert?: string;
  apparelSpecs?: ApparelSpecs;
  alertAcknowledged: boolean;
  createdAt: string;
}

export interface ApparelCritiqueResult {
  printReadinessScore: number;
  verdict: 'ready_for_production' | 'needs_minor_tweaks' | 'high_risk_rework';
  recommendedMethod: string;
  estimatedColorCount: number;
  colorPaletteSummary: string;
  recommendedFabricGsm: string;
  placementGuidance: string;
  risks: string[];
  improvements: string[];
  techPackSummary: string;
  clientApprovalMessage: string;
}

export type ScreeningRecommendation = 'answer_now' | 'callback_later' | 'ignore_spam';
export type ScreeningStatus = 'awaiting_identity' | 'screened_ready' | 'answered' | 'saved_to_crm' | 'blocked';

export interface ScreeningTurn {
  speaker: 'jarvis' | 'caller';
  text: string;
  timestamp: string;
}

export interface ScreenedInteraction {
  id: string;
  channel: 'voice_call' | 'whatsapp' | 'sms';
  phoneNumber: string;
  isKnownContact: boolean;
  claimedName: string;
  claimedOrg: string;
  purposeSummary: string;
  isPotentialOrder: boolean;
  recommendation: ScreeningRecommendation;
  recommendationReason: string;
  screeningQuestionDraft: string;
  spokenVerdict?: string;
  ownerWhatsAppBrief?: string;
  conversationLog: ScreeningTurn[];
  status: ScreeningStatus;
  alertAcknowledged: boolean;
  createdAt: string;
}

export interface ReminderTask {
  id: string;
  title: string;
  notes: string;
  dueAt: string;
  priority: 'high' | 'normal' | 'low';
  category: 'business' | 'personal';
  completed: boolean;
  notified: boolean;
  createdAt: string;
}

export type CrmStage = 'lead' | 'active' | 'vip' | 'followup' | 'blocked';

export interface CrmContact {
  id: string;
  name: string;
  company: string;
  whatsappPhone: string;
  email: string;
  stage: CrmStage;
  nextFollowUpAt: string;
  notes: string;
  lastOrderTotal: number;
  googleResourceName?: string;
  googleEtag?: string;
  createdAt: string;
}

export type VaultFolder = 'SOP' | 'Pricing' | 'Clients' | 'Personal';

export interface VaultNote {
  id: string;
  title: string;
  folder: VaultFolder;
  content: string;
  updatedAt: string;
}

export interface QuickTemplate {
  id: string;
  name: string;
  channel: 'whatsapp' | 'email';
  body: string;
}

export type HabitCategory = 'communication' | 'schedule' | 'business' | 'screening' | 'personal';

export interface LearnedHabit {
  id: string;
  category: HabitCategory;
  rule: string;
  source: 'observed' | 'taught';
  evidence: string;
  active: boolean;
  pinned: boolean;
  usageCount: number;
  updatedAt: string;
}

export interface BehaviorSignal {
  id: string;
  eventType: string;
  hourOfDay: number;
  dayOfWeek: number;
  summary: string;
  timestamp: string;
}

export interface ProactiveSuggestion {
  id: string;
  title: string;
  detail: string;
  actionType: 'navigate' | 'briefing' | 'voice' | 'screen';
  actionTarget: string;
  actionLabel: string;
}

export interface SupplierBlankItem {
  id: string;
  supplierName: string;
  garmentName: string;
  fabricGsm: string;
  unitCost: number;
  currency?: string;
  moq: number;
  leadTimeDays: number;
  whatsappPhone: string;
  notes: string;
  createdAt: string;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  items: OrderItem[];
  subtotal?: number;
  vatRate?: number;
  vatAmount?: number;
  vatIncluded?: boolean;
  total: number;
  currency: string;
  status: 'draft' | 'sent' | 'deposit_paid' | 'paid' | 'overdue';
  depositAmount?: number;
  depositPaidAt?: string;
  dueDate: string;
  notes: string;
  createdAt: string;
}

export interface MeetingNoteRecord {
  id: string;
  title: string;
  clientName: string;
  durationSec: number;
  transcript: string;
  summary: string;
  actionItems: Array<{ title: string; dueAt?: string; priority?: 'high' | 'normal' | 'low' }>;
  memories: Array<{ category: MemoryCategory; fact: string }>;
  isOrder: boolean;
  orderSummary?: string;
  orderItems?: OrderItem[];
  estimatedTotal?: number;
  appliedToVault: boolean;
  createdAt: string;
}

export interface ExpenseRecord {
  id: string;
  vendor: string;
  category: string;
  amount: number;
  currency: string;
  date: string;
  notes: string;
  scannedFromReceipt?: boolean;
  createdAt: string;
}

export interface LiveWebSource {
  url: string;
  title?: string;
  query?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  sources?: Array<{ url: string; title?: string }>;
  toolActions?: string[];
}

export interface AssistantSettings {
  ownerName: string;
  honorific: string;
  businessName: string;
  alertWhatsAppNumber: string;
  screenerGreeting: string;
  currency: string;
  vatEnabled: boolean;
  vatRate: number;
  vatNumber: string;
  bankName: string;
  bankAccountHolder: string;
  bankAccountNumber: string;
  bankBranchCode: string;
  bankAccountType: string;
  bankPaymentReferenceHint: string;
  spokenAlertsEnabled: boolean;
  soundAlertsEnabled: boolean;
  browserNotificationsEnabled: boolean;
  autoLearnHabits: boolean;
  liveVoiceId: string;
  speakingRate: number;
  routingProfile: ModelRoutingProfile;
}

export interface LocalWorkspaceState {
  orders: WhatsAppOrder[];
  screened: ScreenedInteraction[];
  reminders: ReminderTask[];
  contacts: CrmContact[];
  suppliers: SupplierBlankItem[];
  notes: VaultNote[];
  templates: QuickTemplate[];
  habits: LearnedHabit[];
  signals: BehaviorSignal[];
  proactiveSuggestions: ProactiveSuggestion[];
  invoices: InvoiceRecord[];
  expenses: ExpenseRecord[];
  meetings: MeetingNoteRecord[];
  importedGmailIds: string[];
  chatHistory: ChatMessage[];
  iphoneEvents: IphoneActivityEvent[];
  memories: PersonalMemoryItem[];
  automations: JarvisAutomation[];
  auditLog: AuditRecord[];
  settings: AssistantSettings;
}

export type IphoneActivityEventType =
  | 'message'
  | 'call'
  | 'location'
  | 'carplay'
  | 'share'
  | 'shortcut'
  | 'system';

export interface IphoneActivityEvent {
  id: string;
  type: IphoneActivityEventType;
  source: string;
  title: string;
  detail: string;
  timestamp: string;
}

export interface IphoneLiveContext {
  isInstalledPwa: boolean;
  isIOS: boolean;
  isOnline: boolean;
  networkType?: string;
  batteryLevel?: number;
  batteryCharging?: boolean;
  locationLabel?: string;
  latitude?: number;
  longitude?: number;
  lastForegroundSyncAt?: string;
  timezone: string;
}

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  date: string;
  snippet: string;
  body: string;
  unread: boolean;
}

export interface CalendarEventSummary {
  id: string;
  summary: string;
  description?: string;
  location?: string;
  start: string;
  end: string;
  htmlLink?: string;
}

export interface ConfirmActionState {
  title: string;
  description: string;
  details: Array<{ label: string; value: string }>;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
}

export interface VoiceOption {
  id: string;
  displayName: string;
  accent?: string;
  description?: string;
}

export interface PendingCallAction {
  contactName: string;
  company?: string;
  phoneNumber: string;
  channel: 'phone' | 'whatsapp' | 'sms' | 'facetime';
  message?: string;
  note?: string;
}

