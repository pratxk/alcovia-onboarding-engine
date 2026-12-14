import fs from "fs";
import path from "path";
import type { State } from "./types";
import { buildSeedState } from "./seed";

// State store.
//
// The domain logic talks to this module only, so the backing store can be
// swapped without touching the engine:
// - Hosted demo (Vercel): in-memory, seeded on boot so reviewers always
//   land on a living system.
// - Local run with DATA_FILE set: JSON file with atomic replace on every
//   mutation, so restart-safety can be demonstrated (kill the server
//   mid-flow, restart, nothing is lost or duplicated).
// - Production: Postgres with the same shape - unique constraints on
//   processed_trigger_keys.key and notifications.dedupe_key carry the
//   idempotency guarantees (schema in README).

const globalStore = globalThis as unknown as { __alcoviaState?: State };

function dataFile(): string | null {
  return process.env.DATA_FILE || null;
}

function loadFromFile(file: string): State | null {
  try {
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, "utf8")) as State;
  } catch {
    return null;
  }
}

export function getState(): State {
  if (!globalStore.__alcoviaState) {
    const file = dataFile();
    globalStore.__alcoviaState =
      (file && loadFromFile(file)) || buildSeedState(Date.now());
  }
  return globalStore.__alcoviaState;
}

export function saveState(): void {
  const file = dataFile();
  if (!file || !globalStore.__alcoviaState) return;
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(globalStore.__alcoviaState));
  fs.renameSync(tmp, file); // atomic on POSIX
}

export function resetState(): State {
  globalStore.__alcoviaState = buildSeedState(Date.now());
  saveState();
  return globalStore.__alcoviaState;
}

// Simulated clock: the whole engine reads time through here, so the
// fast-forward control (brief §5) is just an offset. In production the
// offset is always 0 and a cron/worker calls tick() every minute.
export function now(): number {
  return Date.now() + getState().clockOffsetMs;
}

export function nextId(state: State, prefix: string): string {
  state.seq += 1;
  return `${prefix}_${state.seq.toString(36)}${Date.now().toString(36)}`;
}
