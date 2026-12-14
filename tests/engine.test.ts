import { describe, expect, it } from "vitest";
import { buildSeedState } from "@/lib/seed";
import {
  recordFirstLogin,
  submitParentForm,
  tick,
  triggerOnboarding,
} from "@/lib/engine";
import { istToEpoch } from "@/lib/time";

const HOUR = 60 * 60 * 1000;
const BASE = "https://demo.example.com";
// A Monday 10:00 AM IST - safely inside the notification window.
const T0 = istToEpoch(2026, 12, 14, 10, 0);

function freshState() {
  const state = buildSeedState(T0);
  state.students = [];
  state.notifications = [];
  state.events = [];
  state.processedTriggerKeys = [];
  return state;
}

const payment = {
  triggerKey: "pay_test_1",
  source: "payment" as const,
  studentName: "Test Student",
  parentName: "Mrs. Test",
  parentPhone: "9812345670",
  parentEmail: "test@example.com",
};

describe("idempotent triggers", () => {
  it("duplicate payment webhook does not double-onboard", () => {
    const state = freshState();
    const first = triggerOnboarding(state, payment, BASE, T0);
    const second = triggerOnboarding(state, payment, BASE, T0 + 1000);
    const third = triggerOnboarding(state, payment, BASE, T0 + 2000);

    expect(first.duplicate).toBe(false);
    expect(second.duplicate).toBe(true);
    expect(third.duplicate).toBe(true);
    expect(state.students).toHaveLength(1);
    // Exactly one link to the parent, one heads-up to the CRO.
    expect(state.notifications).toHaveLength(2);
  });

  it("trial grant behaves identically to payment", () => {
    const state = freshState();
    const { student } = triggerOnboarding(
      state,
      { ...payment, triggerKey: "trial_1", source: "trial" },
      BASE,
      T0,
    );
    expect(student.stage).toBe("awaiting_parent_form");
    expect(state.notifications.some((n) => n.kind === "parent_onboarding_link")).toBe(true);
    expect(state.notifications.some((n) => n.kind === "cro_new_student")).toBe(true);
  });
});

describe("reminder engine", () => {
  it("sends reminders every 4 hours inside the window, to parent and CRO", () => {
    const state = freshState();
    const { student } = triggerOnboarding(state, payment, BASE, T0);

    tick(state, BASE, T0 + 4 * HOUR); // 2 PM
    expect(student.remindersSentInStage).toBe(1);
    tick(state, BASE, T0 + 8 * HOUR); // 6 PM
    expect(student.remindersSentInStage).toBe(2);

    const reminders = state.notifications.filter((n) => n.kind === "parent_form_reminder");
    expect(reminders).toHaveLength(2);
    expect(state.notifications.filter((n) => n.kind === "cro_form_reminder")).toHaveLength(2);
  });

  it("a reminder due at 10 PM goes out at 8 AM next day, not skipped, not at night", () => {
    const state = freshState();
    // Trigger at 6 PM; first reminder due 10 PM -> deferred to 8 AM.
    const evening = istToEpoch(2026, 12, 14, 18, 0);
    const { student } = triggerOnboarding(state, payment, BASE, evening);
    expect(student.nextReminderAt).toBe(istToEpoch(2026, 12, 15, 8, 0));

    tick(state, BASE, istToEpoch(2026, 12, 14, 22, 0)); // 10 PM: nothing
    expect(student.remindersSentInStage).toBe(0);

    tick(state, BASE, istToEpoch(2026, 12, 15, 8, 0)); // 8 AM: fires
    expect(student.remindersSentInStage).toBe(1);
  });

  it("escalates to the CRO after max reminders and stops nagging", () => {
    const state = freshState();
    const { student } = triggerOnboarding(state, payment, BASE, T0);
    // Fast-forward 4 days in 4-hour steps.
    for (let i = 1; i <= 24; i++) tick(state, BASE, T0 + i * 4 * HOUR);

    expect(student.remindersSentInStage).toBe(state.config.maxRemindersBeforeEscalation);
    expect(student.escalatedAt).not.toBeNull();
    expect(student.nextReminderAt).toBeNull();
    expect(state.notifications.some((n) => n.kind === "escalation_to_cro")).toBe(true);
  });

  it("duplicate ticks never duplicate a reminder", () => {
    const state = freshState();
    const { student } = triggerOnboarding(state, payment, BASE, T0);
    const due = T0 + 4 * HOUR;
    tick(state, BASE, due);
    tick(state, BASE, due);
    tick(state, BASE, due);
    expect(student.remindersSentInStage).toBe(1);
    expect(
      state.notifications.filter((n) => n.kind === "parent_form_reminder"),
    ).toHaveLength(1);
  });

  it("paused students get no reminders", () => {
    const state = freshState();
    const { student } = triggerOnboarding(state, payment, BASE, T0);
    student.paused = true;
    tick(state, BASE, T0 + 8 * HOUR);
    expect(student.remindersSentInStage).toBe(0);
  });
});

describe("channel fallback and retries", () => {
  it("falls back WhatsApp -> SMS when the number is not on WhatsApp", () => {
    const state = freshState();
    triggerOnboarding(state, { ...payment, parentPhone: "9822000000" }, BASE, T0);
    const link = state.notifications.filter((n) => n.kind === "parent_onboarding_link");
    expect(link.find((n) => n.channel === "whatsapp")?.status).toBe("failed");
    const sms = link.find((n) => n.channel === "sms");
    expect(sms?.status).toBe("delivered");
    expect(sms?.fallbackFrom).toBe("whatsapp");
  });

  it("invalid number falls through to email and is visible, not silent", () => {
    const state = freshState();
    triggerOnboarding(state, { ...payment, parentPhone: "12345" }, BASE, T0);
    const link = state.notifications.filter((n) => n.kind === "parent_onboarding_link");
    expect(link.filter((n) => n.status === "failed")).toHaveLength(2);
    expect(link.find((n) => n.channel === "email")?.status).toBe("delivered");
  });

  it("transient failure retries with backoff and then delivers", () => {
    const state = freshState();
    triggerOnboarding(state, { ...payment, parentPhone: "9812347777" }, BASE, T0);
    const queued = state.notifications.find(
      (n) => n.kind === "parent_onboarding_link" && n.status === "queued",
    );
    expect(queued).toBeDefined();

    tick(state, BASE, T0 + 2 * 60 * 1000); // after 1-minute backoff
    expect(queued!.status).toBe("delivered");
    expect(queued!.attempts).toBe(2);
  });
});

describe("stage flow", () => {
  it("form submission sends app link immediately and stops form reminders", () => {
    const state = freshState();
    const { student } = triggerOnboarding(state, payment, BASE, T0);
    submitParentForm(
      state, student,
      {
        parentName: "Mrs. Test", studentName: "Test Student",
        studentPhone: "9812345671", school: "DPS", grade: "8",
        city: "Gurugram", goals: "Confidence",
      },
      T0 + HOUR,
    );
    expect(student.stage).toBe("awaiting_app_install");
    // Parent + student both get the download link.
    expect(
      state.notifications.filter((n) => n.kind === "app_download_link"),
    ).toHaveLength(2);

    tick(state, BASE, T0 + 5 * HOUR);
    expect(state.notifications.some((n) => n.kind === "parent_form_reminder")).toBe(false);
    expect(state.notifications.some((n) => n.kind === "app_install_reminder")).toBe(true);
  });

  it("double form submission is harmless", () => {
    const state = freshState();
    const { student } = triggerOnboarding(state, payment, BASE, T0);
    const form = {
      parentName: "Mrs. Test", studentName: "Test Student",
      school: "DPS", grade: "8", city: "Gurugram", goals: "Confidence",
    };
    submitParentForm(state, student, form, T0 + HOUR);
    const again = submitParentForm(state, student, form, T0 + 2 * HOUR);
    expect(again.alreadySubmitted).toBe(true);
    expect(
      state.notifications.filter((n) => n.kind === "app_download_link"),
    ).toHaveLength(1);
  });

  it("first login stops install reminders and starts in-app onboarding", () => {
    const state = freshState();
    const { student } = triggerOnboarding(state, payment, BASE, T0);
    submitParentForm(
      state, student,
      { parentName: "Mrs. Test", studentName: "Test Student", school: "DPS", grade: "8", city: "Gurugram", goals: "x" },
      T0 + HOUR,
    );
    recordFirstLogin(state, student, T0 + 2 * HOUR);
    expect(student.stage).toBe("in_app_onboarding");
    tick(state, BASE, T0 + 10 * HOUR);
    expect(state.notifications.some((n) => n.kind === "app_install_reminder")).toBe(false);
  });
});
