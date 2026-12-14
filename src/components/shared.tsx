"use client";

import { useCallback, useEffect, useState } from "react";
import type { EngineConfig, Question, Student, Notification, DomainEvent, Cro } from "@/lib/types";
import type { AttentionItem } from "@/lib/engine";

export interface AppState {
  now: number;
  config: EngineConfig;
  cros: Cro[];
  students: Student[];
  notifications: Notification[];
  events: DomainEvent[];
  questions: Question[];
  attention: AttentionItem[];
  tickActions: string[];
}

export async function postAction(body: Record<string, unknown>) {
  const res = await fetch("/api/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

export async function postStudent(body: Record<string, unknown>) {
  const res = await fetch("/api/student", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return res.json();
}

// Loads the whole read model and re-loads after every mutation, so the UI
// always shows the engine's true state.
export function useAppState() {
  const [state, setState] = useState<AppState | null>(null);
  const reload = useCallback(async () => {
    const res = await fetch("/api/state", { cache: "no-store" });
    setState(await res.json());
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  return { state, reload };
}

export const STAGE_LABELS: Record<string, string> = {
  awaiting_parent_form: "Awaiting parent form",
  awaiting_app_install: "Awaiting app install",
  in_app_onboarding: "In-app onboarding",
  active: "Active",
};

// Short keys used for stage colour coding across the UI.
export const STAGE_KEYS: Record<string, string> = {
  awaiting_parent_form: "form",
  awaiting_app_install: "install",
  in_app_onboarding: "onboarding",
  active: "active",
};

export function StageChip({ stage }: { stage: string }) {
  return (
    <span className={`chip stage-${STAGE_KEYS[stage] ?? "form"}`}>
      {STAGE_LABELS[stage] ?? stage}
    </span>
  );
}

export function StatusChip({ status }: { status: string }) {
  const tone =
    status === "delivered" ? "ok" : status === "failed" ? "bad" : "warn";
  return <span className={`chip ${tone}`}>{status}</span>;
}

export function ChannelChip({ channel }: { channel: string }) {
  return <span className={`chip channel-${channel}`}>{channel}</span>;
}

export function Avatar({ name, large }: { name: string; large?: boolean }) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span className={`avatar${large ? " large" : ""}`} aria-hidden="true">
      {initials}
    </span>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="loading" role="status">
      <div className="spinner" />
      {label}
    </div>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-mark" aria-hidden="true">✓</div>
      {children}
    </div>
  );
}
