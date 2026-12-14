import type {
  Notification,
  NotificationKind,
  Channel,
  State,
  Student,
} from "./types";
import { DEFAULT_CONFIG, DEFAULT_QUESTIONS, renderTemplate } from "./config";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

// Demo seed, built relative to boot time so the hosted link always shows
// a living pipeline: every stage populated, one channel-fallback case,
// one escalation, one invalid number in "needs attention".
export function buildSeedState(bootNow: number): State {
  const state: State = {
    clockOffsetMs: 0,
    config: structuredClone(DEFAULT_CONFIG),
    cros: [
      { id: "cro_priya", name: "Priya Nair", email: "priya@alcovia.life", phone: "9811001001" },
      { id: "cro_rohan", name: "Rohan Verma", email: "rohan@alcovia.life", phone: "9811001002" },
    ],
    students: [],
    notifications: [],
    events: [],
    processedTriggerKeys: [],
    questions: structuredClone(DEFAULT_QUESTIONS),
    seq: 1000,
  };

  let n = 0;
  const nid = () => `ntf_seed_${++n}`;

  function notify(
    student: Student,
    kind: NotificationKind,
    channel: Channel,
    to: string,
    recipientLabel: string,
    vars: Record<string, string | number>,
    at: number,
    status: Notification["status"] = "delivered",
    error?: string,
  ) {
    state.notifications.push({
      id: nid(),
      studentId: student.id,
      kind,
      channel,
      to,
      recipientLabel,
      body: renderTemplate(state.config.templates[kind] ?? kind, vars),
      status,
      attempts: status === "failed" ? 3 : 1,
      dedupeKey: `seed:${student.id}:${kind}:${n}`,
      createdAt: at,
      sentAt: status === "failed" ? undefined : at,
      error,
    });
  }

  function event(student: Student, type: string, detail: string, at: number) {
    state.events.push({ id: `evt_seed_${state.events.length + 1}`, at, studentId: student.id, type, detail });
  }

  function baseStudent(partial: Partial<Student> & Pick<Student, "id" | "studentName" | "parentName" | "parentPhone" | "parentEmail" | "croId" | "source" | "triggerKey" | "stage" | "createdAt">): Student {
    const student: Student = {
      stageEnteredAt: partial.createdAt,
      paused: false,
      remindersSentInStage: 0,
      nextReminderAt: null,
      escalatedAt: null,
      onboardingTokenIssuedAt: partial.createdAt,
      answers: {},
      missedSessions: 0,
      studyNudgeLevel: 0,
      ...partial,
    };
    state.students.push(student);
    state.processedTriggerKeys.push(student.triggerKey);
    return student;
  }

  const link = (s: Student) => `/onboard/demo-token-for-${s.id}`;

  // 1. Just paid, link sent an hour ago.
  const aarav = baseStudent({
    id: "stu_aarav", studentName: "Aarav Sharma", parentName: "Mrs. Sharma",
    parentPhone: "9812345670", parentEmail: "sharma.family@example.com",
    croId: "cro_priya", source: "payment", triggerKey: "pay_demo_aarav",
    stage: "awaiting_parent_form", createdAt: bootNow - 1 * HOUR,
  });
  aarav.nextReminderAt = bootNow + 3 * HOUR;
  notify(aarav, "parent_onboarding_link", "whatsapp", aarav.parentPhone, "Parent (Mrs. Sharma)",
    { parentName: aarav.parentName, studentName: aarav.studentName, link: link(aarav), expiryHours: 72 }, bootNow - 1 * HOUR);
  notify(aarav, "cro_new_student", "email", "priya@alcovia.life", "CRO (Priya Nair)",
    { studentName: aarav.studentName, parentName: aarav.parentName, parentPhone: aarav.parentPhone }, bootNow - 1 * HOUR);
  event(aarav, "triggered", "Payment succeeded (pay_demo_aarav). Onboarding started.", bootNow - 1 * HOUR);

  // 2. Parent not on WhatsApp (number ends 0000): fell back to SMS. 2 reminders in.
  const diya = baseStudent({
    id: "stu_diya", studentName: "Diya Patel", parentName: "Mr. Patel",
    parentPhone: "9822000000", parentEmail: "patel.family@example.com",
    croId: "cro_rohan", source: "payment", triggerKey: "pay_demo_diya",
    stage: "awaiting_parent_form", createdAt: bootNow - 9 * HOUR,
  });
  diya.remindersSentInStage = 2;
  diya.nextReminderAt = bootNow + 30 * 60 * 1000;
  notify(diya, "parent_onboarding_link", "whatsapp", diya.parentPhone, "Parent (Mr. Patel)",
    { parentName: diya.parentName, studentName: diya.studentName, link: link(diya), expiryHours: 72 },
    bootNow - 9 * HOUR, "failed", "Number not on WhatsApp");
  const fallback = state.notifications[state.notifications.length - 1];
  notify(diya, "parent_onboarding_link", "sms", diya.parentPhone, "Parent (Mr. Patel)",
    { parentName: diya.parentName, studentName: diya.studentName, link: link(diya), expiryHours: 72 }, bootNow - 9 * HOUR);
  state.notifications[state.notifications.length - 1].fallbackFrom = "whatsapp";
  void fallback;
  notify(diya, "parent_form_reminder", "sms", diya.parentPhone, "Parent (Mr. Patel)",
    { parentName: diya.parentName, studentName: diya.studentName, link: link(diya), reminderNumber: 1 }, bootNow - 5 * HOUR);
  notify(diya, "parent_form_reminder", "sms", diya.parentPhone, "Parent (Mr. Patel)",
    { parentName: diya.parentName, studentName: diya.studentName, link: link(diya), reminderNumber: 2 }, bootNow - 1 * HOUR);
  event(diya, "triggered", "Payment succeeded (pay_demo_diya). Onboarding started.", bootNow - 9 * HOUR);
  event(diya, "channel_fallback", "WhatsApp failed (number not on WhatsApp); delivered via SMS.", bootNow - 9 * HOUR);

  // 3. Escalated after 6 reminders - automation stopped, CRO owns it now.
  const kabir = baseStudent({
    id: "stu_kabir", studentName: "Kabir Singh", parentName: "Mrs. Singh",
    parentPhone: "9833456781", parentEmail: "singh.family@example.com",
    croId: "cro_priya", source: "payment", triggerKey: "pay_demo_kabir",
    stage: "awaiting_parent_form", createdAt: bootNow - 3 * DAY,
  });
  kabir.remindersSentInStage = 6;
  kabir.escalatedAt = bootNow - 5 * HOUR;
  kabir.nextReminderAt = null;
  for (let i = 1; i <= 6; i++) {
    notify(kabir, "parent_form_reminder", "whatsapp", kabir.parentPhone, "Parent (Mrs. Singh)",
      { parentName: kabir.parentName, studentName: kabir.studentName, link: link(kabir), reminderNumber: i },
      bootNow - 3 * DAY + i * 8 * HOUR);
  }
  notify(kabir, "escalation_to_cro", "email", "priya@alcovia.life", "CRO (Priya Nair)",
    { studentName: kabir.studentName, stage: "awaiting parent form", reminderNumber: 6, parentName: kabir.parentName, parentPhone: kabir.parentPhone, parentEmail: kabir.parentEmail },
    bootNow - 5 * HOUR);
  event(kabir, "escalated", "6 reminders sent with no response. Escalated to CRO Priya Nair; automated reminders paused.", bootNow - 5 * HOUR);

  // 4. Form done, waiting for app install.
  const ananya = baseStudent({
    id: "stu_ananya", studentName: "Ananya Iyer", parentName: "Dr. Iyer",
    parentPhone: "9844567892", parentEmail: "iyer.family@example.com",
    studentPhone: "9844567893",
    croId: "cro_rohan", source: "payment", triggerKey: "pay_demo_ananya",
    stage: "awaiting_app_install", createdAt: bootNow - 1 * DAY,
  });
  ananya.stageEnteredAt = bootNow - 6 * HOUR;
  ananya.remindersSentInStage = 1;
  ananya.nextReminderAt = bootNow + 2 * HOUR;
  ananya.formData = {
    parentName: "Dr. Iyer", studentName: "Ananya Iyer", studentPhone: "9844567893",
    school: "Delhi Public School, Gurugram", grade: "9", city: "Gurugram",
    goals: "Olympiad preparation and confidence in public speaking",
    submittedAt: bootNow - 6 * HOUR,
  };
  notify(ananya, "app_download_link", "whatsapp", ananya.parentPhone, "Parent (Dr. Iyer)",
    { parentName: ananya.parentName, studentName: ananya.studentName, appLink: "https://alcovia.life/app" }, bootNow - 6 * HOUR);
  notify(ananya, "app_download_link", "whatsapp", ananya.studentPhone!, "Student (Ananya Iyer)",
    { parentName: ananya.parentName, studentName: ananya.studentName, appLink: "https://alcovia.life/app" }, bootNow - 6 * HOUR);
  notify(ananya, "app_install_reminder", "whatsapp", ananya.parentPhone, "Parent (Dr. Iyer)",
    { studentName: ananya.studentName, appLink: "https://alcovia.life/app", reminderNumber: 1 }, bootNow - 2 * HOUR);
  event(ananya, "form_completed", "Parent submitted the onboarding form. App download link sent to parent and student.", bootNow - 6 * HOUR);

  // 5. In-app onboarding, mid-questions. Said NO to exam prep.
  const vihaan = baseStudent({
    id: "stu_vihaan", studentName: "Vihaan Reddy", parentName: "Mrs. Reddy",
    parentPhone: "9855678904", parentEmail: "reddy.family@example.com",
    studentPhone: "9855678905",
    croId: "cro_priya", source: "trial", triggerKey: "trial_demo_vihaan",
    stage: "in_app_onboarding", createdAt: bootNow - 2 * DAY,
  });
  vihaan.stageEnteredAt = bootNow - 3 * HOUR;
  vihaan.appInstalledAt = bootNow - 3 * HOUR;
  vihaan.firstLoginAt = bootNow - 3 * HOUR;
  vihaan.answers = { grade: "8", exam_prep: "no", interests: ["Business", "Sports"] };
  vihaan.formData = {
    parentName: "Mrs. Reddy", studentName: "Vihaan Reddy", studentPhone: "9855678905",
    school: "Shiv Nadar School, Gurugram", grade: "8", city: "Gurugram",
    goals: "Entrepreneurship exposure", submittedAt: bootNow - 1 * DAY,
  };
  event(vihaan, "first_login", "App installed and first login detected. Adaptive onboarding started.", bootNow - 3 * HOUR);

  // 6. Active, missed yesterday's study log, student nudged.
  const myra = baseStudent({
    id: "stu_myra", studentName: "Myra Khan", parentName: "Mr. Khan",
    parentPhone: "9866789015", parentEmail: "khan.family@example.com",
    studentPhone: "9866789016",
    croId: "cro_rohan", source: "payment", triggerKey: "pay_demo_myra",
    stage: "active", createdAt: bootNow - 12 * DAY,
  });
  myra.stageEnteredAt = bootNow - 10 * DAY;
  myra.onboardingCompletedAt = bootNow - 10 * DAY;
  myra.lastStudyLogAt = bootNow - 2 * DAY;
  myra.lastActiveAt = bootNow - 1 * DAY;
  myra.studyNudgeLevel = 1;
  myra.answers = { grade: "10", exam_prep: "yes", exam_which: "NTSE", interests: ["Science"] };
  notify(myra, "study_log_nudge_student", "whatsapp", myra.studentPhone!, "Student (Myra Khan)",
    { studentName: myra.studentName }, bootNow - 14 * HOUR);
  event(myra, "study_nudge", "No study log yesterday. Nudged the student (level 1).", bootNow - 14 * HOUR);

  // 7. Active and healthy.
  const sara = baseStudent({
    id: "stu_sara", studentName: "Sara Thomas", parentName: "Mrs. Thomas",
    parentPhone: "9877890126", parentEmail: "thomas.family@example.com",
    studentPhone: "9877890127",
    croId: "cro_priya", source: "payment", triggerKey: "pay_demo_sara",
    stage: "active", createdAt: bootNow - 20 * DAY,
  });
  sara.stageEnteredAt = bootNow - 18 * DAY;
  sara.onboardingCompletedAt = bootNow - 18 * DAY;
  sara.lastStudyLogAt = bootNow - 2 * HOUR;
  sara.lastActiveAt = bootNow - 2 * HOUR;
  sara.answers = { grade: "7", exam_prep: "no", interests: ["Design", "Music"] };

  // 8. Invalid parent phone: every send failed, sitting in needs-attention.
  const arjun = baseStudent({
    id: "stu_arjun", studentName: "Arjun Mehta", parentName: "Mr. Mehta",
    parentPhone: "12345", parentEmail: "mehta.family@example.com",
    croId: "cro_rohan", source: "trial", triggerKey: "trial_demo_arjun",
    stage: "awaiting_parent_form", createdAt: bootNow - 5 * HOUR,
  });
  arjun.nextReminderAt = bootNow + 4 * HOUR;
  notify(arjun, "parent_onboarding_link", "whatsapp", arjun.parentPhone, "Parent (Mr. Mehta)",
    { parentName: arjun.parentName, studentName: arjun.studentName, link: link(arjun), expiryHours: 72 },
    bootNow - 5 * HOUR, "failed", "Invalid mobile number");
  notify(arjun, "parent_onboarding_link", "sms", arjun.parentPhone, "Parent (Mr. Mehta)",
    { parentName: arjun.parentName, studentName: arjun.studentName, link: link(arjun), expiryHours: 72 },
    bootNow - 5 * HOUR, "failed", "Invalid mobile number");
  notify(arjun, "parent_onboarding_link", "email", arjun.parentEmail, "Parent (Mr. Mehta)",
    { parentName: arjun.parentName, studentName: arjun.studentName, link: link(arjun), expiryHours: 72 },
    bootNow - 5 * HOUR);
  state.notifications[state.notifications.length - 1].fallbackFrom = "sms";
  event(arjun, "channel_fallback", "WhatsApp and SMS failed (invalid mobile number); delivered via email. Number needs correction.", bootNow - 5 * HOUR);

  return state;
}
