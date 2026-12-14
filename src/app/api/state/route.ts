import { NextResponse } from "next/server";
import { getState, now } from "@/lib/store";
import { needsAttention, tick } from "@/lib/engine";
import { saveState } from "@/lib/store";

export const dynamic = "force-dynamic";

// One read model for the whole UI. Also runs a scheduler tick first, the
// way a per-minute cron would in production - so simply opening the
// admin panel after time has passed shows reminders already fired.
export async function GET(request: Request) {
  const state = getState();
  const baseUrl = new URL(request.url).origin;
  const actions = tick(state, baseUrl, now());
  if (actions.length) saveState();
  return NextResponse.json({
    now: now(),
    config: state.config,
    cros: state.cros,
    students: state.students,
    notifications: [...state.notifications].sort((a, b) => b.createdAt - a.createdAt),
    events: [...state.events].sort((a, b) => b.at - a.at),
    questions: state.questions,
    attention: needsAttention(state, now()),
    tickActions: actions,
  });
}
