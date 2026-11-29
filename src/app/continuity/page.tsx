"use client";

import Link from "next/link";
import { useState, type ChangeEvent } from "react";
import { FIRST_LESSON_ID, getLessonContext } from "@/lib/course";
import { useProgress, restoreProgress } from "@/lib/progress";
import { makeCheckpoint, parseCheckpoint, MAX_CHECKPOINT_BYTES, type Checkpoint } from "@/lib/checkpoint";

const button = "rounded-md border border-line-strong px-4 py-2 text-sm font-medium hover:border-accent disabled:opacity-50";
const card = "rounded-lg border border-line bg-surface p-5 space-y-3";

export default function ContinuityPage() {
  const progress = useProgress();
  const [candidate, setCandidate] = useState<Checkpoint | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const id = progress.lastLesson ?? FIRST_LESSON_ID;
  const current = getLessonContext(id)?.lesson;
  const context = [
    "Act as my mathematics tutor. Assume no prerequisite knowledge until demonstrated.",
    "Teach one concept at a time: intuition, notation, worked example, independent exercise, feedback, and a short retention check.",
    "Do not answer an active assessment or treat self-reported completion as mastery.",
    "Use the provided textbook sections when available; cite source and PDF page; never invent references.",
    "Current resume lesson: " + (current?.title ?? id),
    "Course lessons marked complete: " + progress.doneCount,
    "Review queue: " + (Object.values(progress.queue).map(q => q.title + " (" + q.misses + " misses)").join("; ") || "None recorded"),
    "At the end, summarize topics studied, independent results, misconceptions and next action. Ask before saving or changing any record.",
  ].join("\n");

  function download() {
    const file = makeCheckpoint(progress);
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "mathcs-checkpoint-" + file.exportedAt.slice(0, 10) + ".json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setNotice("Checkpoint download requested. Keep it in private storage.");
  }

  async function selectFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    setCandidate(null);
    setNotice("");
    setError("");
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > MAX_CHECKPOINT_BYTES) throw new Error("Checkpoint exceeds 1 MiB.");
      setCandidate(parseCheckpoint(await file.text()));
    } catch {
      setError("Invalid, oversized or incompatible checkpoint. No progress changed.");
    }
  }

  function restore() {
    if (!candidate || progress.examLive) return;
    if (!window.confirm("Replace your current local progress with this checkpoint? Download a backup first.")) return;
    try {
      restoreProgress(candidate.progress);
      setCandidate(null);
      setError("");
      setNotice("Checkpoint restored in this browser.");
    } catch {
      setError("Browser storage is unavailable; restore did not complete.");
    }
  }

  async function copyContext() {
    try {
      await navigator.clipboard.writeText(context);
      setNotice("Tutor context copied. Paste it into your preferred AI.");
      setError("");
    } catch {
      setError("Clipboard unavailable. Select and copy the context below.");
    }
  }

  if (!progress.hydrated || progress.examLive) return <main className="p-6">Learning continuity is available outside active examinations.</main>;
  return (
    <div className="max-w-[840px] mx-auto p-5 sm:p-9 space-y-5">
      <Link href="/" className="text-accent text-sm underline">Back to course</Link>
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold">Learning continuity</h1>
        <p className="text-ink-muted">Your course is independent of any one AI conversation. Back up your progress and take your learning context to your preferred tutor.</p>
      </header>
      <section className={card}>
        <h2 className="text-xl font-semibold">Resume</h2>
        <p className="text-ink-muted">{current?.title ?? "Start at the beginning"} · {progress.doneCount} lessons marked complete</p>
        <Link href={"/lesson/" + id} className="inline-block text-accent underline">Continue lesson</Link>
      </section>
      <section className={card}>
        <h2 className="text-xl font-semibold">Private progress checkpoint</h2>
        <p className="text-sm text-ink-muted">Export after each study session. This file contains academic progress, not a verified credential. Store it privately, not in a public repository.</p>
        <button type="button" className={button} onClick={download}>Download checkpoint</button>
        <div className="space-y-2">
          <label htmlFor="checkpoint-file" className="block text-sm font-medium">Restore from an existing checkpoint</label>
          <input id="checkpoint-file" type="file" accept=".json,application/json" onChange={selectFile} className="block max-w-full text-sm" />
          {candidate && <div className="space-y-2 text-sm">
            <p>Backup from {candidate.exportedAt}. {Object.values(candidate.progress.done).filter(Boolean).length} lessons marked complete.</p>
            <p>Restore replaces local progress; it does not merge attempts. Download your current checkpoint first.</p>
            <button type="button" className={button} onClick={restore}>Restore selected checkpoint</button>
          </div>}
        </div>
      </section>
      <section className={card}>
        <h2 className="text-xl font-semibold">External AI classroom</h2>
        <p className="text-sm text-ink-muted">Copy this handoff into ChatGPT or another tutor. No model API is invoked by this page. Your AI provider's own limits apply. Nothing is sent automatically.</p>
        <textarea aria-label="Tutor context" value={context} readOnly rows={10} className="w-full rounded-md border border-line bg-bg p-3 text-sm" />
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={copyContext} className={button}>Copy tutor context</button>
          <a className={button} href="https://chatgpt.com/" target="_blank" rel="noreferrer">Open ChatGPT</a>
        </div>
      </section>
      {notice && <p role="status" className="text-accent text-sm">{notice}</p>}
      {error && <p role="alert" className="text-sm">{error}</p>}
      <p className="text-xs text-ink-muted">This is local-first portability, not cloud sync. A future authenticated database and agent tools will automate retrieval and checkpointing.</p>
    </div>
  );
}
