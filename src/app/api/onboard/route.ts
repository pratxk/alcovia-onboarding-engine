import { NextResponse } from "next/server";
import { getState, now, saveState } from "@/lib/store";
import { verifyOnboardingToken } from "@/lib/tokens";
import { submitParentForm } from "@/lib/engine";

export const dynamic = "force-dynamic";

// The parent-facing onboarding form behind the secure link.
// The token scopes access to exactly one student and expires.
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const state = getState();
  const verified = verifyOnboardingToken(token, now());
  if (!verified.ok) {
    return NextResponse.json({ ok: false, reason: verified.reason }, { status: 403 });
  }
  const student = state.students.find((s) => s.id === verified.studentId);
  if (!student) {
    return NextResponse.json({ ok: false, reason: "not_found" }, { status: 404 });
  }
  return NextResponse.json({
    ok: true,
    studentName: student.studentName,
    parentName: student.parentName,
    alreadySubmitted: student.stage !== "awaiting_parent_form",
    expiresAt: verified.expiresAt,
  });
}

export async function POST(request: Request) {
  const state = getState();
  const body = await request.json();
  const verified = verifyOnboardingToken(body.token ?? "", now());
  if (!verified.ok) {
    return NextResponse.json({ ok: false, reason: verified.reason }, { status: 403 });
  }
  const student = state.students.find((s) => s.id === verified.studentId);
  if (!student) {
    return NextResponse.json({ ok: false, reason: "not_found" }, { status: 404 });
  }
  const { alreadySubmitted } = submitParentForm(state, student, body.form, now());
  saveState();
  return NextResponse.json({ ok: true, alreadySubmitted });
}
