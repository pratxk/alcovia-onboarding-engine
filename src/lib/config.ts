import type { EngineConfig, Question } from "./types";

// Sensible defaults, all editable from the admin panel (brief Stage 3:
// "configurable from the admin panel, not hard-coded").
//
// Reminder policy decision (brief asks us to decide and justify):
// every 4 hours inside 8 AM-8 PM gives at most 3 reminders a day.
// After 6 reminders (~2 days) the parent has had fair warning and the
// problem is probably not forgetfulness — a wrong number, a doubt about
// the program, a family decision. So we stop automated reminders and
// escalate to the CRO with full context for a human call. Nagging beyond
// that burns goodwill with exactly the parents we want to keep.
export const DEFAULT_CONFIG: EngineConfig = {
  reminderIntervalHours: 4,
  quietHoursStart: 8,
  quietHoursEnd: 20,
  maxRemindersBeforeEscalation: 6,
  onboardingLinkExpiryHours: 72,
  channelOrder: ["whatsapp", "sms", "email"],
  studyLogCutoffHourIst: 19,
  inactivityEscalationDays: 3,
  templates: {
    parent_onboarding_link:
      "Namaste {{parentName}}, welcome to Alcovia! {{studentName}}'s seat is confirmed. Please complete this short onboarding form so we can set up their app and mentor: {{link}} (link valid for {{expiryHours}} hours). - Team Alcovia",
    cro_new_student:
      "New student in onboarding: {{studentName}} (parent {{parentName}}, {{parentPhone}}). Onboarding link sent. You are the assigned CRO.",
    parent_form_reminder:
      "Reminder {{reminderNumber}}: Namaste {{parentName}}, {{studentName}}'s Alcovia onboarding form is still pending. It takes 3 minutes: {{link}}",
    cro_form_reminder:
      "Follow-up: {{studentName}}'s parent has not completed the onboarding form yet (reminder {{reminderNumber}} sent to parent).",
    app_download_link:
      "Thank you {{parentName}}! {{studentName}} is all set. Please install the Alcovia app and log in with this number: {{appLink}}",
    app_install_reminder:
      "Reminder {{reminderNumber}}: {{studentName}}'s Alcovia app is not installed/logged in yet. Download here: {{appLink}}",
    cro_app_install_reminder:
      "Follow-up: {{studentName}} has not installed/logged into the app yet (reminder {{reminderNumber}} sent).",
    escalation_to_cro:
      "ESCALATION: {{studentName}} is stuck at stage {{stage}} after {{reminderNumber}} reminders. Parent: {{parentName}}, {{parentPhone}}, {{parentEmail}}. Please call the family - automation has paused reminders for this student.",
    study_log_nudge_student:
      "Hi {{studentName}}, today's study log is still pending. Two minutes in the Alcovia app keeps your streak alive!",
    study_log_nudge_parent:
      "Namaste {{parentName}}, {{studentName}} has not submitted today's study log yet. A gentle nudge from you helps more than ours.",
    session_missed:
      "{{studentName}} missed a scheduled mentor session. The CRO will reschedule and confirm with you.",
    inactivity_escalation:
      "ESCALATION: {{studentName}} has been inactive for {{days}} days despite nudges. Parent: {{parentName}}, {{parentPhone}}. Please check in with the family.",
  },
};

export function renderTemplate(
  template: string,
  vars: Record<string, string | number>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) =>
    vars[key] !== undefined ? String(vars[key]) : `{{${key}}}`,
  );
}

// Stage 5 question tree. Branching is rule-based on purpose: the set is
// small, the cost of a contradictory question is high, and an ops person
// must be able to edit it without a deploy. An LLM would earn its place
// later for free-text understanding (e.g. classifying a student's stated
// goal) and for generating mentor briefs - never for deciding eligibility.
export const DEFAULT_QUESTIONS: Question[] = [
  {
    id: "grade",
    text: "Which grade are you in?",
    type: "single",
    options: ["6", "7", "8", "9", "10"],
    showIf: [],
  },
  {
    id: "exam_prep",
    text: "Are you preparing for a competitive exam (Olympiad, NTSE, JEE/NEET foundation)?",
    type: "single",
    options: ["yes", "no"],
    showIf: [],
  },
  {
    id: "exam_which",
    text: "Which exam are you preparing for?",
    type: "single",
    options: ["Olympiad", "NTSE", "JEE foundation", "NEET foundation", "Other"],
    // Only ever shown to students who said yes - the contradiction guard.
    showIf: [{ questionId: "exam_prep", operator: "eq", value: "yes" }],
  },
  {
    id: "exam_hours",
    text: "How many hours a day do you study for the exam outside school?",
    type: "single",
    options: ["<1", "1-2", "2-4", "4+"],
    showIf: [{ questionId: "exam_prep", operator: "eq", value: "yes" }],
  },
  {
    id: "interests",
    text: "What are you most curious about? Pick up to 3.",
    type: "multi",
    options: ["Business", "Coding", "Science", "Design", "Sports", "Music", "Writing"],
    showIf: [],
  },
  {
    id: "business_idea",
    text: "You picked Business - have you ever sold anything or run a small venture?",
    type: "single",
    options: ["yes", "not yet"],
    showIf: [{ questionId: "interests", operator: "includes", value: "Business" }],
  },
  {
    id: "coding_level",
    text: "How would you rate your coding right now?",
    type: "single",
    options: ["Never tried", "Beginner", "Built something small", "Confident"],
    showIf: [{ questionId: "interests", operator: "includes", value: "Coding" }],
  },
  {
    id: "health_goal",
    text: "Pick one health habit you want to build this month.",
    type: "single",
    options: ["Sleep by 10 PM", "Daily sport / walk", "Less screen time", "Eat breakfast daily"],
    showIf: [],
  },
  {
    id: "mentor_style",
    text: "What do you want most from your mentor?",
    type: "single",
    options: ["Study discipline", "Career clarity", "Confidence", "Help launching a venture"],
    showIf: [],
  },
  {
    id: "venture_mentor",
    text: "For your venture, what help matters most first?",
    type: "single",
    options: ["Finding an idea", "First customers", "Pricing", "Building the product"],
    showIf: [
      { questionId: "mentor_style", operator: "eq", value: "Help launching a venture" },
    ],
  },
  {
    id: "goal_text",
    text: "In one line: what would make this year a win for you?",
    type: "text",
    showIf: [],
    helpText: "Free text. In production an LLM would classify this into a goal theme for the mentor brief - it would never gate which questions you see.",
  },
];
