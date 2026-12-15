## Context

Task 1 (`add-itp-cohort-platform`) already provides `cycles`, `enrollments` (immutable `day1_date`), roles, and WIB helpers in `server/cohort.js`. The current app also has an authored content registry (`content/exams/…`) with a fail-closed validator and a server-authoritative grading engine. The new bank is external curriculum material (three documents, not yet provided) that must be ingested, not hand-authored. See `proposal.md` for motivation.

## Goals / Non-Goals

**Goals:**

- Ingest the existing question bank into a normalized, subject-tagged store with validation.
- Serve a deterministic weekly slice to students' self-learning days.
- Anchor rotation to Sunday early morning WIB and guarantee no premature repeats.
- Give admins/teachers a read-only inspection of inventory and rotation.

**Non-Goals:**

- Authoring UI for arbitrary users (content still comes from curriculum).
- Changing the grading engine (reuse existing attempt/receipt/snapshot flow).
- Real-time adaptive difficulty or per-item mastery tracking in this change.

## Decisions

1. **Deterministic rotation computed on read, not a mandatory cron.** The active rotation index is derived from the cycle's week relative to a fixed anchor at **Sunday 00:00 WIB**. This makes "Sunday early morning" an inherent boundary and needs no scheduler; an optional materialization job can snapshot the index later. _Alternative:_ hard cron job — rejected as a hard dependency (adds ops; can be layered later).
2. **Global rotation per cycle (shared set).** All students in a cycle see the same rotated slice, which is fair and matches "rotasi bank soal per cycle". _Alternative:_ per-student random slice — deferred (design allows a per-student seed later).
3. **Subject-partitioned windows.** The bank is partitioned by the four subjects; each rotation picks a disjoint contiguous window per subject (stable order by id). This yields predictable, exhaust-before-wrap behavior per subject. _Alternative:_ one mixed pool — rejected (breaks the four-subject day mapping).
4. **Ingestion as a validated content asset + import script.** The three documents are converted to a normalized JSON seed (by curriculum) and loaded through a validator mirroring `content-validation.js`. _Alternative:_ parse the raw docs at runtime — rejected (opaque formats, fragile).
5. **Mapping to Task 1 days.** Self-learning days (Day 2–5 pattern) pull the subject windows for the active rotation; the roadmap read model from Task 1 is extended with the slice. Read-only for students.
6. **Admin/teacher inspection is read-only in this change.** Inventory counts, current rotation index, and per-cycle mapping.

## Risks / Trade-offs

- **Unknown document formats** → define a normalized ingestion schema first; finalize mapping only after the three docs are provided.
- **Boundary definition of "dini hari"** → confirm exact clock time (00:00 vs 02:00 WIB); implement as configurable anchor, default 00:00 WIB Sunday.
- **Large bank memory/response size** → paginate slices per subject/day; never return the whole bank to the client.
- **Fairness/quality of rotation** → stable ordering + disjoint windows; validate coverage so every cycle has enough items per subject.
- **Timezone drift** → all rotation math uses the existing WIB (`Asia/Jakarta`) helpers.

## Migration Plan

- Additive tables only: `question_bank` (items) and `question_rotation` (cycle/week → item-id mapping or computed index). Existing content/progress untouched.
- Backfill: none required; until the bank seed exists the bank views show an empty state.
- Rollback: additive and read-only for students; disable the dashboard slice via a flag.

## Open Questions

- The three curriculum documents and their field structure (needed to finalize ingestion schema and item mapping).
- Rotation scope: global-per-cycle (chosen default) vs per-student shuffle — confirm with product.
- Exact "dini hari" time and whether a materialized cron snapshot is required.
- How many items per subject per day, and whether the four subjects map to fixed days (Day 2/3/4/5) or are re-shuffled each rotation.
- Whether admins may manually (re)seed or pin a rotation.
