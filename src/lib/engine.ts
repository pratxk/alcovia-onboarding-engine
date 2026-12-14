import type {
  Channel,
  Notification,
  NotificationKind,
  ParentFormData,
  Stage,
  State,
  Student,
} from "./types";
import { renderTemplate } from "./config";
import { sendOnChannel } from "./channels";
import { createOnboardingToken } from "./tokens";
import { nextId } from "./store";
import {
  formatIst,
  isWithinQuietWindow,
  istDateString,
  istParts,
  nextAllowedSendTime,
} from "./time";

// ---------------------------------------------------------------------------
// The engine. Every state change goes through here and is recorded as an
// event, so the admin panel can never disagree with reality.
//
// Reliability rules (brief §4):
// - Idempotent triggers: a payment webhook / trial grant carries a unique
//   key; replaying it is a no-op that returns the existing student.
// - Idempotent messages: every logical message has a dedupe key; the
//   outbox refuses a second copy, so retries and duplicate ticks are safe.
// - Nothing fails silently: a failed send retries with backoff, falls back
//   to the next channel, and if every channel fails it stays visible in
//   "needs attention" with the error.
// - Restart-safe: all scheduling state (nextReminderAt, attempts,
//   nextRetryAt) lives in the store, not in timers. tick() is a pure
//   function of (state, now); after a restart the next tick picks up
//   exactly where things left off.
// ---------------------------------------------------------------------------

const HOUR = 60 * 60 * 1000;
const RETRY_BACKOFF_MINUTES = [1, 5, 15];
const MAX_ATTEMPTS = 3;

export function logEvent(
  state: State,
  studentId: string | undefined,
  type: string,
  detail: string,
  at: number,
) {
  state.events.push({ id: nextId(state, "evt"), at, studentId, type, detail });
}

export function onboardingLink(state: State, student: Student, baseUrl: string): string {
  const token = createOnboardingToken(
    student.id,
    student.onboardingTokenIssuedAt,
    state.config.onboardingLinkExpiryHours,
  );
  return `${baseUrl}/onboard/${token}`;
}

interface Recipient {
  label: string;
  phone?: string;
  email?: string;
}

// Send one logical message to one recipient, walking the configured
// channel order until one succeeds. Every attempt is an outbox row.
export function sendMessage(
  state: State,
  student: Student,
  kind: NotificationKind,
  recipient: Recipient,
  vars: Record<string, string | number>,
  dedupeKey: string,
  at: number,
): Notification | null {
  // Dedupe: if this logical message already went out (or is queued),
  // do nothing. This is what makes duplicate ticks/webhooks harmless.
  const existing = state.notifications.find(
    (n) => n.dedupeKey === dedupeKey && n.status !== "failed",
  );
  if (existing) return existing;

  const body = renderTemplate(state.config.templates[kind] ?? kind, vars);
  let lastFailure: Notification | null = null;

  for (const channel of state.config.channelOrder) {
    const to = channel === "email" ? recipient.email : recipient.phone;
    if (!to) continue;

    const notification: Notification = {
      id: nextId(state, "ntf"),
      studentId: student.id,
      kind,
      channel,
      to,
      recipientLabel: recipient.label,
      body,
      status: "queued",
      attempts: 1,
      dedupeKey: lastFailure ? `${dedupeKey}:fb:${channel}` : dedupeKey,
      createdAt: at,
      fallbackFrom: lastFailure?.channel,
    };
    state.notifications.push(notification);

    const result = sendOnChannel(channel, to, body, 1);
    if (result.ok) {
      notification.status = "delivered";
      notification.sentAt = at;
      if (lastFailure) {
        logEvent(
          state, student.id, "channel_fallback",
          `${kind} to ${recipient.label}: ${lastFailure.channel} failed (${lastFailure.error}); delivered via ${channel}.`,
          at,
        );
      }
      return notification;
    }

    notification.status = "failed";
    notification.error = result.error;
    lastFailure = notification;

    if (!result.permanent) {
      // Transient: schedule a retry of this same channel instead of
      // falling back immediately.
      notification.status = "queued";
      notification.nextRetryAt = at + RETRY_BACKOFF_MINUTES[0] * 60 * 1000;
      logEvent(
        state, student.id, "send_retry_scheduled",
        `${kind} to ${recipient.label} via ${channel} failed (${result.error}); retry scheduled.`,
        at,
      );
      return notification;
    }
    // Permanent failure on this channel: fall through to the next one.
  }

  // Every channel failed. The failed rows stay in the outbox and surface
  // in "needs attention" - never silent.
  logEvent(
    state, student.id, "send_failed_all_channels",
    `${kind} to ${recipient.label} failed on every channel. Needs attention.`,
    at,
  );
  return lastFailure;
}

function parentRecipient(student: Student): Recipient {
  return {
    label: `Parent (${student.parentName})`,
    phone: student.parentPhone,
    email: student.parentEmail,
  };
}

function studentRecipient(student: Student): Recipient {
  return {
    label: `Student (${student.studentName})`,
    phone: student.studentPhone,
    email: student.parentEmail,
  };
}

function croRecipient(state: State, student: Student): Recipient {
  const cro = state.cros.find((c) => c.id === student.croId);
  return {
    label: `CRO (${cro?.name ?? "unassigned"})`,
    phone: cro?.phone,
    email: cro?.email,
  };
}

// Least-loaded CRO assignment, so new students spread across the team.
function assignCro(state: State): string {
  const counts = new Map<string, number>();
  for (const s of state.students) {
    if (s.stage !== "active") counts.set(s.croId, (counts.get(s.croId) ?? 0) + 1);
  }
  return [...state.cros].sort(
    (a, b) => (counts.get(a.id) ?? 0) - (counts.get(b.id) ?? 0),
  )[0].id;
}

function scheduleNextReminder(state: State, student: Student, from: number) {
  const due = from + state.config.reminderIntervalHours * HOUR;
  student.nextReminderAt = nextAllowedSendTime(
    due,
    state.config.quietHoursStart,
    state.config.quietHoursEnd,
  );
}

function enterStage(state: State, student: Student, stage: Stage, at: number) {
  student.stage = stage;
  student.stageEnteredAt = at;
  student.remindersSentInStage = 0;
  student.escalatedAt = null;
}

// --- Stage 1 + 2: trigger -------------------------------------------------

export interface TriggerInput {
  triggerKey: string; // payment id, or trial grant id - the idempotency key
  source: "payment" | "trial";
  studentName: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string;
}

export function triggerOnboarding(
  state: State,
  input: TriggerInput,
  baseUrl: string,
  at: number,
): { student: Student; duplicate: boolean } {
  // Duplicate webhook / double-clicked trial grant: return what exists.
  if (state.processedTriggerKeys.includes(input.triggerKey)) {
    const existing = state.students.find((s) => s.triggerKey === input.triggerKey)!;
    logEvent(
      state, existing.id, "duplicate_trigger_ignored",
      `Duplicate ${input.source} event ${input.triggerKey} ignored; onboarding already running.`,
      at,
    );
    return { student: existing, duplicate: true };
  }
  state.processedTriggerKeys.push(input.triggerKey);

  const student: Student = {
    id: nextId(state, "stu"),
    studentName: input.studentName,
    parentName: input.parentName,
    parentPhone: input.parentPhone,
    parentEmail: input.parentEmail,
    croId: assignCro(state),
    source: input.source,
    triggerKey: input.triggerKey,
    stage: "awaiting_parent_form",
    createdAt: at,
    stageEnteredAt: at,
    paused: false,
    remindersSentInStage: 0,
    nextReminderAt: null,
    escalatedAt: null,
    onboardingTokenIssuedAt: at,
    answers: {},
    missedSessions: 0,
    studyNudgeLevel: 0,
  };
  state.students.push(student);
  scheduleNextReminder(state, student, at);

  // The first link goes immediately even at night: the parent just paid
  // (or was just granted a trial) and is expecting it. Quiet hours govern
  // follow-ups, not this transactional message. (Assumption, in README.)
  sendMessage(
    state, student, "parent_onboarding_link", parentRecipient(student),
    {
      parentName: student.parentName,
      studentName: student.studentName,
      link: onboardingLink(state, student, baseUrl),
      expiryHours: state.config.onboardingLinkExpiryHours,
    },
    `${student.id}:parent_onboarding_link`,
    at,
  );
  sendMessage(
    state, student, "cro_new_student", croRecipient(state, student),
    {
      studentName: student.studentName,
      parentName: student.parentName,
      parentPhone: student.parentPhone,
    },
    `${student.id}:cro_new_student`,
    at,
  );
  logEvent(
    state, student.id, "triggered",
    `${input.source === "payment" ? "Payment succeeded" : "Trial granted"} (${input.triggerKey}). Onboarding link sent to parent; CRO notified.`,
    at,
  );
  return { student, duplicate: false };
}

// --- Stage 4: form completed -> app install --------------------------------

export function submitParentForm(
  state: State,
  student: Student,
  form: Omit<ParentFormData, "submittedAt">,
  at: number,
): { alreadySubmitted: boolean } {
  if (student.stage !== "awaiting_parent_form") {
    return { alreadySubmitted: true }; // double-submit is harmless
  }
  student.formData = { ...form, submittedAt: at };
  if (form.studentPhone) student.studentPhone = form.studentPhone;
  if (form.studentName) student.studentName = form.studentName;
  enterStage(state, student, "awaiting_app_install", at);
  scheduleNextReminder(state, student, at);

  const vars = {
    parentName: student.parentName,
    studentName: student.studentName,
    appLink: "https://alcovia.life/app",
  };
  sendMessage(state, student, "app_download_link", parentRecipient(student), vars,
    `${student.id}:app_download_link:parent`, at);
  if (student.studentPhone) {
    sendMessage(state, student, "app_download_link", studentRecipient(student), vars,
      `${student.id}:app_download_link:student`, at);
  }
  logEvent(
    state, student.id, "form_completed",
    "Parent submitted the onboarding form. App download link sent immediately.",
    at,
  );
  return { alreadySubmitted: false };
}

// "Installed / first login" detection: the app calls our API on first
// launch with the student's identity (deep-link token from the download
// SMS, or phone-number login). First authenticated session = first login.
// Install alone (store callback) is a weaker signal, so the stage only
// completes on first login; install is recorded for funnel metrics.
export function recordAppInstalled(state: State, student: Student, at: number) {
  if (!student.appInstalledAt) {
    student.appInstalledAt = at;
    logEvent(state, student.id, "app_installed", "App install detected (first launch ping).", at);
  }
}

export function recordFirstLogin(state: State, student: Student, at: number) {
  recordAppInstalled(state, student, at);
  if (student.stage === "awaiting_app_install") {
    student.firstLoginAt = at;
    student.lastActiveAt = at;
    enterStage(state, student, "in_app_onboarding", at);
    student.nextReminderAt = null;
    logEvent(
      state, student.id, "first_login",
      "First login detected. Adaptive in-app onboarding started; install reminders stopped.",
      at,
    );
  }
}

// --- Stage 5: adaptive questions -------------------------------------------

export function answerQuestion(
  state: State,
  student: Student,
  questionId: string,
  answer: string | string[],
  at: number,
) {
  student.answers[questionId] = answer;
  student.lastActiveAt = at;
  logEvent(state, student.id, "question_answered", `Answered "${questionId}".`, at);
}

export function completeInAppOnboarding(state: State, student: Student, at: number) {
  if (student.stage !== "in_app_onboarding") return;
  student.onboardingCompletedAt = at;
  student.lastActiveAt = at;
  enterStage(state, student, "active", at);
  student.nextReminderAt = null;
  logEvent(
    state, student.id, "onboarding_completed",
    "Adaptive onboarding complete. Student is active; engagement monitoring on.",
    at,
  );
}

// --- Stage 6: engagement ----------------------------------------------------

export function recordStudyLog(state: State, student: Student, at: number) {
  student.lastStudyLogAt = at;
  student.lastActiveAt = at;
  student.studyNudgeLevel = 0;
  logEvent(state, student.id, "study_log", "Daily study log submitted.", at);
}

export function recordMissedSession(state: State, student: Student, at: number) {
  student.missedSessions += 1;
  const vars = { studentName: student.studentName };
  const key = `${student.id}:session_missed:${student.missedSessions}`;
  sendMessage(state, student, "session_missed", studentRecipient(student), vars, `${key}:student`, at);
  sendMessage(state, student, "session_missed", parentRecipient(student), vars, `${key}:parent`, at);
  sendMessage(state, student, "session_missed", croRecipient(state, student), vars, `${key}:cro`, at);
  logEvent(state, student.id, "session_missed", "Mentor session missed; student, parent and CRO notified.", at);
}

// --- Scheduler tick ----------------------------------------------------------
// Called every minute in production (cron/worker), and after every
// fast-forward in the demo. Pure function of (state, now): restart-safe.

export function tick(state: State, baseUrl: string, at: number): string[] {
  const actions: string[] = [];
  retryFailedSends(state, at, actions);
  for (const student of state.students) {
    if (student.paused) continue;
    if (student.stage === "awaiting_parent_form" || student.stage === "awaiting_app_install") {
      maybeSendReminder(state, student, baseUrl, at, actions);
    }
    if (student.stage === "active") {
      checkEngagement(state, student, at, actions);
    }
  }
  return actions;
}

function retryFailedSends(state: State, at: number, actions: string[]) {
  for (const n of state.notifications) {
    if (n.status !== "queued" || !n.nextRetryAt || n.nextRetryAt > at) continue;
    const student = state.students.find((s) => s.id === n.studentId);
    if (!student) continue;
    n.attempts += 1;
    const result = sendOnChannel(n.channel, n.to, n.body, n.attempts);
    if (result.ok) {
      n.status = "delivered";
      n.sentAt = at;
      n.nextRetryAt = undefined;
      n.error = undefined;
      actions.push(`Retry delivered: ${n.kind} to ${n.recipientLabel} via ${n.channel}`);
      logEvent(state, student.id, "send_retry_delivered",
        `${n.kind} to ${n.recipientLabel} delivered on retry (attempt ${n.attempts}).`, at);
    } else if (n.attempts >= MAX_ATTEMPTS || result.permanent) {
      n.status = "failed";
      n.error = result.error;
      n.nextRetryAt = undefined;
      actions.push(`Retry exhausted: ${n.kind} to ${n.recipientLabel}`);
      logEvent(state, student.id, "send_failed",
        `${n.kind} to ${n.recipientLabel} failed after ${n.attempts} attempts (${result.error}). Needs attention.`, at);
    } else {
      n.nextRetryAt = at + RETRY_BACKOFF_MINUTES[n.attempts - 1] * 60 * 1000;
      n.error = result.error;
    }
  }
}

function maybeSendReminder(
  state: State,
  student: Student,
  baseUrl: string,
  at: number,
  actions: string[],
) {
  if (!student.nextReminderAt || student.nextReminderAt > at) return;
  if (student.escalatedAt) return;

  const { quietHoursStart, quietHoursEnd } = state.config;
  if (!isWithinQuietWindow(at, quietHoursStart, quietHoursEnd)) {
    // Due during quiet hours (e.g. clock jumped): defer to window start.
    // Deferred, never skipped, never sent at night.
    student.nextReminderAt = nextAllowedSendTime(at, quietHoursStart, quietHoursEnd);
    logEvent(state, student.id, "reminder_deferred_quiet_hours",
      `Reminder due during quiet hours; deferred to ${formatIst(student.nextReminderAt)}.`, at);
    actions.push(`Deferred reminder for ${student.studentName} to ${formatIst(student.nextReminderAt)} (quiet hours)`);
    return;
  }

  student.remindersSentInStage += 1;
  const num = student.remindersSentInStage;
  const isFormStage = student.stage === "awaiting_parent_form";

  sendMessage(
    state, student,
    isFormStage ? "parent_form_reminder" : "app_install_reminder",
    parentRecipient(student),
    {
      parentName: student.parentName,
      studentName: student.studentName,
      reminderNumber: num,
      link: onboardingLink(state, student, baseUrl),
      appLink: "https://alcovia.life/app",
    },
    `${student.id}:${student.stage}:reminder:${num}:parent`,
    at,
  );
  sendMessage(
    state, student,
    isFormStage ? "cro_form_reminder" : "cro_app_install_reminder",
    croRecipient(state, student),
    { studentName: student.studentName, reminderNumber: num },
    `${student.id}:${student.stage}:reminder:${num}:cro`,
    at,
  );
  actions.push(`Reminder ${num} sent for ${student.studentName} (${student.stage})`);
  logEvent(state, student.id, "reminder_sent",
    `Reminder ${num} sent to parent and CRO (${student.stage}).`, at);

  if (num >= state.config.maxRemindersBeforeEscalation) {
    escalate(state, student, at, actions);
  } else {
    scheduleNextReminder(state, student, at);
  }
}

function escalate(state: State, student: Student, at: number, actions: string[]) {
  student.escalatedAt = at;
  student.nextReminderAt = null;
  sendMessage(
    state, student, "escalation_to_cro", croRecipient(state, student),
    {
      studentName: student.studentName,
      stage: student.stage.replaceAll("_", " "),
      reminderNumber: student.remindersSentInStage,
      parentName: student.parentName,
      parentPhone: student.parentPhone,
      parentEmail: student.parentEmail,
    },
    `${student.id}:${student.stage}:escalation`,
    at,
  );
  actions.push(`Escalated ${student.studentName} to CRO after ${student.remindersSentInStage} reminders`);
  logEvent(state, student.id, "escalated",
    `${student.remindersSentInStage} reminders with no response. Escalated to CRO; automated reminders stopped.`, at);
}

function checkEngagement(state: State, student: Student, at: number, actions: string[]) {
  const { quietHoursStart, quietHoursEnd, studyLogCutoffHourIst, inactivityEscalationDays } =
    state.config;
  if (!isWithinQuietWindow(at, quietHoursStart, quietHoursEnd)) return;

  const todayIst = istDateString(at);
  const loggedToday =
    student.lastStudyLogAt !== undefined &&
    istDateString(student.lastStudyLogAt) === todayIst;
  const pastCutoff = istParts(at).hour >= studyLogCutoffHourIst;

  if (!loggedToday && pastCutoff && student.lastStudyNudgeDate !== todayIst) {
    student.studyNudgeLevel = Math.min(student.studyNudgeLevel + 1, 3);
    student.lastStudyNudgeDate = todayIst;
    const level = student.studyNudgeLevel;
    if (level === 1) {
      sendMessage(state, student, "study_log_nudge_student", studentRecipient(student),
        { studentName: student.studentName },
        `${student.id}:study_nudge:${todayIst}:student`, at);
      actions.push(`Study-log nudge to student ${student.studentName}`);
      logEvent(state, student.id, "study_nudge", "No study log by cutoff. Nudged the student (level 1).", at);
    } else if (level === 2) {
      sendMessage(state, student, "study_log_nudge_parent", parentRecipient(student),
        { parentName: student.parentName, studentName: student.studentName },
        `${student.id}:study_nudge:${todayIst}:parent`, at);
      actions.push(`Study-log nudge to parent of ${student.studentName}`);
      logEvent(state, student.id, "study_nudge", "Still no study log. Nudged the parent (level 2).", at);
    } else {
      sendMessage(state, student, "inactivity_escalation", croRecipient(state, student),
        {
          studentName: student.studentName, days: level,
          parentName: student.parentName, parentPhone: student.parentPhone,
        },
        `${student.id}:study_nudge:${todayIst}:cro`, at);
      actions.push(`Study-log escalation to CRO for ${student.studentName}`);
      logEvent(state, student.id, "study_escalation", "Repeated missed study logs. Escalated to CRO with context (level 3).", at);
    }
  }

  // Repeated inactivity -> CRO, once per day at most (dedupe key by date).
  const lastActive = student.lastActiveAt ?? student.stageEnteredAt;
  const inactiveDays = Math.floor((at - lastActive) / (24 * HOUR));
  if (inactiveDays >= inactivityEscalationDays) {
    const sent = sendMessage(
      state, student, "inactivity_escalation", croRecipient(state, student),
      {
        studentName: student.studentName, days: inactiveDays,
        parentName: student.parentName, parentPhone: student.parentPhone,
      },
      `${student.id}:inactivity:${todayIst}`,
      at,
    );
    if (sent && sent.createdAt === at) {
      actions.push(`Inactivity escalation for ${student.studentName} (${inactiveDays}d)`);
      logEvent(state, student.id, "inactivity_escalation",
        `Inactive for ${inactiveDays} days. Escalated to CRO.`, at);
    }
  }
}

// --- Admin overrides ---------------------------------------------------------

export function resendCurrentStep(
  state: State,
  student: Student,
  baseUrl: string,
  at: number,
) {
  // Manual override: a fresh dedupe key (timestamped) so it really sends,
  // and it does not disturb the automated reminder schedule.
  const stamp = `${student.id}:manual_resend:${at}`;
  if (student.stage === "awaiting_parent_form") {
    student.onboardingTokenIssuedAt = at; // fresh expiry on resend
    sendMessage(state, student, "parent_onboarding_link", parentRecipient(student),
      {
        parentName: student.parentName, studentName: student.studentName,
        link: onboardingLink(state, student, baseUrl),
        expiryHours: state.config.onboardingLinkExpiryHours,
      }, stamp, at);
  } else if (student.stage === "awaiting_app_install") {
    sendMessage(state, student, "app_download_link", parentRecipient(student),
      {
        parentName: student.parentName, studentName: student.studentName,
        appLink: "https://alcovia.life/app",
      }, stamp, at);
  }
  logEvent(state, student.id, "manual_resend", "Admin manually resent the current step.", at);
}

export interface AttentionItem {
  studentId: string;
  studentName: string;
  reason: string;
  since: number;
}

export function needsAttention(state: State, at: number): AttentionItem[] {
  const items: AttentionItem[] = [];
  for (const student of state.students) {
    const failed = state.notifications.filter(
      (n) => n.studentId === student.id && n.status === "failed",
    );
    // A failure only needs attention if no later message of the same kind
    // got through (fallback success clears it).
    const unresolved = failed.filter(
      (f) =>
        !state.notifications.some(
          (n) =>
            n.studentId === student.id &&
            n.kind === f.kind &&
            n.status === "delivered" &&
            n.createdAt >= f.createdAt,
        ),
    );
    for (const f of unresolved) {
      items.push({
        studentId: student.id,
        studentName: student.studentName,
        reason: `${f.kind.replaceAll("_", " ")} to ${f.recipientLabel} failed on ${f.channel}: ${f.error}`,
        since: f.createdAt,
      });
    }
    if (student.escalatedAt) {
      items.push({
        studentId: student.id,
        studentName: student.studentName,
        reason: `Escalated to CRO - stuck at ${student.stage.replaceAll("_", " ")} after ${student.remindersSentInStage} reminders`,
        since: student.escalatedAt,
      });
    } else if (
      student.stage !== "active" &&
      at - student.stageEnteredAt > 48 * HOUR
    ) {
      items.push({
        studentId: student.id,
        studentName: student.studentName,
        reason: `Stuck at ${student.stage.replaceAll("_", " ")} for over 48 hours`,
        since: student.stageEnteredAt,
      });
    }
  }
  return items.sort((a, b) => a.since - b.since);
}
