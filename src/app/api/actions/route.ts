import { NextResponse } from "next/server";
import { getState, now, resetState, saveState } from "@/lib/store";
import {
  recordMissedSession,
  resendCurrentStep,
  tick,
  triggerOnboarding,
} from "@/lib/engine";
import { validateQuestions } from "@/lib/questions";
import type { EngineConfig, Question } from "@/lib/types";

export const dynamic = "force-dynamic";

// Admin + simulation actions. In production the payment webhook would be
// its own signed endpoint (Razorpay signature verification); here the
// "simulate payment" button posts the same payload shape.
export async function POST(request: Request) {
  const state = getState();
  const baseUrl = new URL(request.url).origin;
  const body = await request.json();
  const at = now();
  let result: Record<string, unknown> = { ok: true };

  switch (body.type) {
    case "payment_webhook": {
      const { student, duplicate } = triggerOnboarding(
        state,
        {
          triggerKey: body.paymentId,
          source: "payment",
          studentName: body.studentName,
          parentName: body.parentName,
          parentPhone: body.parentPhone,
          parentEmail: body.parentEmail,
        },
        baseUrl,
        at,
      );
      result = { ok: true, studentId: student.id, duplicate };
      break;
    }
    case "grant_trial": {
      // Trial grant id is generated per click in the UI; a double-click
      // reuses the same id, so the second grant is a no-op.
      const { student, duplicate } = triggerOnboarding(
        state,
        {
          triggerKey: body.grantId,
          source: "trial",
          studentName: body.studentName,
          parentName: body.parentName,
          parentPhone: body.parentPhone,
          parentEmail: body.parentEmail,
        },
        baseUrl,
        at,
      );
      result = { ok: true, studentId: student.id, duplicate };
      break;
    }
    case "advance_clock": {
      state.clockOffsetMs += body.hours * 60 * 60 * 1000;
      const actions = tick(state, baseUrl, now());
      result = { ok: true, now: now(), actions };
      break;
    }
    case "tick": {
      result = { ok: true, actions: tick(state, baseUrl, at) };
      break;
    }
    case "pause":
    case "resume": {
      const student = state.students.find((s) => s.id === body.studentId);
      if (student) student.paused = body.type === "pause";
      break;
    }
    case "resend": {
      const student = state.students.find((s) => s.id === body.studentId);
      if (student) resendCurrentStep(state, student, baseUrl, at);
      break;
    }
    case "missed_session": {
      const student = state.students.find((s) => s.id === body.studentId);
      if (student) recordMissedSession(state, student, at);
      break;
    }
    case "update_config": {
      const config = body.config as EngineConfig;
      state.config = { ...state.config, ...config };
      break;
    }
    case "update_questions": {
      const questions = body.questions as Question[];
      const errors = validateQuestions(questions);
      if (errors.length) {
        return NextResponse.json({ ok: false, errors }, { status: 400 });
      }
      state.questions = questions;
      break;
    }
    case "reset_demo": {
      resetState();
      break;
    }
    default:
      return NextResponse.json({ ok: false, error: "Unknown action" }, { status: 400 });
  }

  saveState();
  return NextResponse.json(result);
}
