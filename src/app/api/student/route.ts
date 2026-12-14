import { NextResponse } from "next/server";
import { getState, now, saveState } from "@/lib/store";
import {
  answerQuestion,
  completeInAppOnboarding,
  recordAppInstalled,
  recordFirstLogin,
  recordStudyLog,
} from "@/lib/engine";
import { nextQuestion } from "@/lib/questions";

export const dynamic = "force-dynamic";

// Simulates the student app calling home: install ping, first login,
// adaptive-question answers, daily study log.
export async function POST(request: Request) {
  const state = getState();
  const body = await request.json();
  const student = state.students.find((s) => s.id === body.studentId);
  if (!student) {
    return NextResponse.json({ ok: false, error: "Student not found" }, { status: 404 });
  }
  const at = now();

  switch (body.action) {
    case "install":
      recordAppInstalled(state, student, at);
      break;
    case "login":
      recordFirstLogin(state, student, at);
      break;
    case "answer": {
      answerQuestion(state, student, body.questionId, body.answer, at);
      if (nextQuestion(state.questions, student.answers) === null) {
        completeInAppOnboarding(state, student, at);
      }
      break;
    }
    case "study_log":
      recordStudyLog(state, student, at);
      break;
    default:
      return NextResponse.json({ ok: false, error: "Unknown action" }, { status: 400 });
  }

  saveState();
  return NextResponse.json({ ok: true, stage: student.stage });
}
