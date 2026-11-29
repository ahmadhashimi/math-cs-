import { TRACK_OUTLINES } from "@/lib/course";
import { FINAL_EXAM_ID } from "@/lib/types";
import type { PersistedState, QueueItem, WeakLesson } from "@/lib/progress";

const lessons = new Set(TRACK_OUTLINES.flatMap(t => t.lessons.map(l => l.id)));
const exams = new Set([...TRACK_OUTLINES.map(t => t.id), FINAL_EXAM_ID]);

export const MAX_CHECKPOINT_BYTES = 1024 * 1024;
export type Checkpoint = {
  format: "mathcs-progress";
  version: 1;
  exportedAt: string;
  progress: PersistedState;
};

function fail(): never {
  throw new Error("Invalid or incompatible Math-CS checkpoint. Your current progress was not changed.");
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) fail();
  return value as Record<string, unknown>;
}

function mapValues<T>(value: unknown, allowed: Set<string>, parse: (v: unknown) => T): Record<string, T> {
  return Object.fromEntries(Object.entries(record(value)).map(([key, val]) => {
    if (!allowed.has(key)) fail();
    return [key, parse(val)];
  }));
}
function bool(v: unknown): boolean {
  if (typeof v !== "boolean") fail();
  return v;
}
function count(v: unknown): number {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0) fail();
  return v;
}
function title(v: unknown): string {
  if (typeof v !== "string" || v.length > 500) fail();
  return v;
}

export function makeCheckpoint(progress: PersistedState): Checkpoint {
  // Explicit projection excludes theme, exam overlays, transient state and actions.
  const { done, passed, attempts, weak, queue, lastLesson, seen } = progress;
  return { format: "mathcs-progress", version: 1, exportedAt: new Date().toISOString(),
    progress: { done, passed, attempts, weak, queue, lastLesson, seen } };
}

export function parseCheckpoint(raw: string): Checkpoint {
  if (new TextEncoder().encode(raw).length > MAX_CHECKPOINT_BYTES) fail();
  const file = record(JSON.parse(raw));
  if (file.format !== "mathcs-progress" || file.version !== 1 ||
      typeof file.exportedAt !== "string" || !Number.isFinite(Date.parse(file.exportedAt))) fail();
  const p = record(file.progress);
  const last = p.lastLesson;
  if (last !== null && (typeof last !== "string" || !lessons.has(last))) fail();
  const weak = mapValues(p.weak, exams, (v): WeakLesson[] => {
    if (!Array.isArray(v) || v.length > lessons.size) fail();
    return v.map(item => {
      const w = record(item);
      if (typeof w.id !== "string" || !lessons.has(w.id)) fail();
      return { id: w.id, title: title(w.title) };
    });
  });
  const queue = Object.fromEntries(Object.entries(record(p.queue)).map(([key, val]): [string, QueueItem] => {
    const q = record(val);
    const { lessonId, kind } = q;
    if (typeof lessonId !== "string" || !lessons.has(lessonId) ||
        (kind !== "quiz" && kind !== "write") || key !== lessonId + "|" + kind) fail();
    return [key, { lessonId, kind, title: title(q.title), misses: count(q.misses) }];
  }));
  return { format: "mathcs-progress", version: 1, exportedAt: file.exportedAt,
    progress: { done: mapValues(p.done, lessons, bool), passed: mapValues(p.passed, exams, bool),
      attempts: mapValues(p.attempts, exams, count), weak, queue, lastLesson: last, seen: bool(p.seen) } };
}
