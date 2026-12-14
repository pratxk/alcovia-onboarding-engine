// Domain types for the onboarding & engagement engine.
//
// A student moves through stages. Every stage transition and every message
// is recorded, so the admin panel always reflects reality (brief §4.5).

export type Stage =
  | "awaiting_parent_form" // Stage 2-3: link sent, waiting for parent
  | "awaiting_app_install" // Stage 4: form done, waiting for install + first login
  | "in_app_onboarding" //    Stage 5: answering adaptive questions
  | "active"; //              Stage 6: onboarded, engagement monitoring

export type Channel = "whatsapp" | "sms" | "email";

export type NotificationKind =
  | "parent_onboarding_link"
  | "cro_new_student"
  | "parent_form_reminder"
  | "cro_form_reminder"
  | "app_download_link"
  | "app_install_reminder"
  | "cro_app_install_reminder"
  | "escalation_to_cro"
  | "study_log_nudge_student"
  | "study_log_nudge_parent"
  | "session_missed"
  | "inactivity_escalation";

export type NotificationStatus = "queued" | "sent" | "delivered" | "failed";

export interface Cro {
  id: string;
  name: string;
  email: string;
  phone: string;
}

export interface ParentFormData {
  parentName: string;
  studentName: string;
  studentPhone?: string;
  school: string;
  grade: string;
  city: string;
  goals: string;
  submittedAt: number;
}

export interface Student {
  id: string;
  studentName: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string;
  studentPhone?: string;
  croId: string;
  source: "payment" | "trial";
  // Idempotency key of the event that created this student
  // (payment id for webhooks, grant id for trials).
  triggerKey: string;
  stage: Stage;
  createdAt: number;
  stageEnteredAt: number;
  paused: boolean;
  // Reminder bookkeeping for the current stage.
  remindersSentInStage: number;
  nextReminderAt: number | null;
  escalatedAt: number | null;
  onboardingTokenIssuedAt: number;
  formData?: ParentFormData;
  appInstalledAt?: number;
  firstLoginAt?: number;
  answers: Record<string, string | string[]>;
  onboardingCompletedAt?: number;
  // Stage 6 engagement signals.
  lastStudyLogAt?: number;
  lastActiveAt?: number;
  missedSessions: number;
  studyNudgeLevel: number; // 0 none, 1 nudged student, 2 nudged parent, 3 escalated
  lastStudyNudgeDate?: string; // IST date string, so we nudge at most once a day per level
}

export interface Notification {
  id: string;
  studentId: string;
  kind: NotificationKind;
  channel: Channel;
  to: string;
  recipientLabel: string; // e.g. "Parent (Mrs. Sharma)", "CRO (Priya)"
  body: string;
  status: NotificationStatus;
  attempts: number;
  // Unique per logical message: a retry or a duplicate tick can never
  // create a second copy of the same message.
  dedupeKey: string;
  createdAt: number;
  sentAt?: number;
  nextRetryAt?: number;
  error?: string;
  fallbackFrom?: Channel;
}

export interface DomainEvent {
  id: string;
  at: number;
  studentId?: string;
  type: string;
  detail: string;
}

export interface EngineConfig {
  reminderIntervalHours: number;
  quietHoursStart: number; // IST hour, inclusive (8 = 8:00 AM)
  quietHoursEnd: number; //   IST hour, exclusive (20 = 8:00 PM)
  maxRemindersBeforeEscalation: number;
  onboardingLinkExpiryHours: number;
  channelOrder: Channel[]; // primary first, then fallbacks
  studyLogCutoffHourIst: number; // nudge if no study log by this IST hour
  inactivityEscalationDays: number;
  templates: Record<string, string>;
}

export interface QuestionCondition {
  questionId: string;
  operator: "eq" | "neq" | "includes" | "not_includes" | "answered";
  value?: string;
}

export interface Question {
  id: string;
  text: string;
  type: "single" | "multi" | "text";
  options?: string[];
  // The question is only ever shown when every condition holds for the
  // answers given so far. This is what makes contradictory content
  // impossible by construction.
  showIf: QuestionCondition[];
  helpText?: string;
}

export interface State {
  clockOffsetMs: number;
  config: EngineConfig;
  cros: Cro[];
  students: Student[];
  notifications: Notification[];
  events: DomainEvent[];
  processedTriggerKeys: string[];
  questions: Question[];
  seq: number;
}
