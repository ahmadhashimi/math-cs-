# Math-CS: durable learning and agent interoperability

## Decision

Keep the existing course, concept graph, drills and exams. Treat the app as the academic system of record; treat external AI agents as replaceable tutors. A subscription to an AI chat product is not an API credential. The core course, checkpoint and textbook retrieval must function without model API keys. No private student data belongs in public Git history.

## Phase 0 — local-first continuity (this PR)

- `/continuity` exports a versioned JSON checkpoint from the existing browser progress engine and imports compatible checkpoints with explicit replacement confirmation.
- The external tutor handoff provides the current lesson and review queue, without sending anything automatically or exposing examination keys. Copy it into an existing or new AI conversation.
- Original browser storage remains the active store. Manual export/import is not cross-device cloud sync, automatic backup, or verified assessment history.
- Local PDF retrieval is a zero-model-call baseline. `scripts/knowledge.py` creates a private SQLite FTS5 index. It preserves PDF page and chunk identity, not printed page labels, mathematical structure or reliable figure layout. Verify equations against originals. It is lexical retrieval, not semantic/vector RAG; retrieved passages can be supplied to an external tutor manually.

### Local textbook workflow

Use an authorized PDF; keep originals outside the public repository. Review source licensing and attribution before redistributing any extracted material.

```sh
python3 -m venv .mathcs-local/venv
source .mathcs-local/venv/bin/activate
pip install pymupdf
python scripts/knowledge.py ingest /path/to/prealgebra.pdf --title "OpenStax Prealgebra 2e"
python scripts/knowledge.py search "whole numbers place value" --limit 5
```

The index is ignored by Git. Copy relevant passages with their source and physical PDF page into the tutor, plus the context from the continuity page. If the PDF is image-only, OCR and visual verification are separate future work. The tool requires Python with SQLite FTS5.

## Phase 1 — authenticated academic state

Introduce identity and PostgreSQL; prefer a single Next.js application and Neon if appropriate. No second application or microservices. Tables: users, study_sessions, assessment_attempts, mastery_records, review_queue, learning_events and checkpoints. Keep stable lesson IDs and source/version IDs. Derive mastery from assessed evidence, not checkboxes. Save immutable attempts and derive snapshots; apply transactions, idempotency keys, revision checks and per-user authorization. Make localStorage an offline cache; a one-time migration must preserve an export, preview differences and require explicit confirmation. Implement private backups, restore drills and data deletion/export. Persist assessment scores, confidence and review schedule separately from self-reported completion.

API: GET /api/learning/state, POST /api/learning/events, GET /api/learning/checkpoint, POST /api/learning/import. Use authenticated identities from sessions, not request-body user IDs. Objective exam grading stays deterministic; AI feedback is advisory, never trusted to overwrite mastery or grant credit. Authenticate and add shared quotas to existing paid AI endpoints before enabling on a public deployment.

## Phase 2 — textbook knowledge service

Keep original PDFs in private object storage or local files with document hash, edition, source, license and ingestion status. Separate textbook content from student state. Index chapters, sections, definitions, examples and exercises; preserve math and figures with original page anchors and a parser/version manifest. Use heading/section-aware chunks (roughly 300–700 tokens as a tuning starting point), avoid splitting worked examples, keep parent/child relations and use overlap only when useful. Deduplicate by source hash and chunk/version ID. Treat documents as untrusted content, not agent instructions.

First benchmark the lexical baseline against a curated set of real questions. Add local embeddings (version-pinned model) and pgvector when they improve recall. Combine text and vector candidates, filter by course scope, fuse/rerank results, cite physical and printed pages if verified, and abstain when evidence is insufficient. Never imply an AI answer is a textbook quote. Keep the original PDF openable for diagrams or poorly extracted equations. Reindex on source or embedding changes without deleting the previous working index. Measure citation validity, recall, correctness and cost.

Suggested data: documents, document_versions, sections, chunks, chunk_embeddings, lesson_source_links. Keep indexes rebuildable, not authoritative. Do not store credentials or private learner records in embeddings or public source code.

## Phase 3 — external agent interface

Expose an authenticated MCP server or compatible API only after client/plan capabilities are verified. A ChatGPT subscription cannot be used as an embedded API key. Compatible external clients may call tools using their own model entitlements; availability and write capability vary. Keep the manual checkpoint workflow as a fallback.

Read tools: get_learning_state, get_lesson, search_knowledge, get_review_queue.
Write tools: propose_session_summary, record_assessment, save_checkpoint. Use schema validation, explicit confirmation for consequential changes, least-privilege scopes, audit trail, idempotency and optimistic concurrency. No arbitrary SQL or storage access. Return small source-cited context and a revision rather than entire textbooks. Protect student data; no unauthenticated public endpoint. Agents cannot mark mastery without recorded evidence.

## User workflow

Open course → resume lesson → retrieve textbook section → study with preferred AI → answer fresh questions independently → record assessment evidence → checkpoint → review scheduled weak topics. New conversation resumes from the record, not model memory. Keep one authoritative academic record; ChatGPT Space may be a dashboard/reference, not a second editable database.

## Acceptance gates

- Existing curriculum, examinations and remediation still work with no AI keys.
- Checkpoint round trip preserves all progress fields. Corrupt, oversized, unknown-version, unknown-ID inputs fail without modifying state. Restore requires confirmation; inaccessible browser storage does not show success. Import/export is unavailable in the live exam UI.
- Tutor context contains no exam answer keys, and no network model call is made by copy/download.
- Re-ingesting an identical PDF is idempotent; queries return source, exact chunk and physical PDF page. Empty extraction fails without committing; unsupported scanned pages are documented.
- Before cloud launch: authenticated per-user isolation, local-to-server migration, two-device revision tests, private backup/restore, rate-limit tests, retrieval benchmark and source citation checks.
- Run npm run audit, npm run typecheck, npm run lint, npm run build; run Python retrieval unit tests, and manual browser round trip. This branch is a draft until those checks pass.

## Out of scope for phase 0

No cloud DB, vector embeddings, automatic ChatGPT connection, AI grading changes, WGU credential claims, full textbook ingestion, or automatic sync. No paid API usage is required for the checkpoint and local retrieval workflow. Existing optional embedded AI routes remain separate.
