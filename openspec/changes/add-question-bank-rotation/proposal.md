## Why

Task 1 gave the platform a 7-day cohort roadmap, but the self-learning days have no curated material source. The curriculum team (om Leo) already maintains a large TOEFL ITP question bank in three documents. We need to ingest that existing bank and surface a **per-cycle rotating slice** in the student dashboard so each week shows fresh material **without anyone re-authoring content by hand**. Rotation happens once per cycle, on **Sunday early morning (WIB)**.

## What Changes

- Model the existing question bank ("bank soal") as a normalized, subject-tagged bank (Listening Comprehension, Structure, Written Expression, Reading Comprehension) ingested from the three curriculum documents.
- Expose the **current rotation** of the bank on the student's self-learning days (the four subjects), alongside the Task 1 roadmap.
- Implement **deterministic weekly rotation**: one rotation per cycle; the active set advances once per week, with the boundary at **Sunday early morning WIB**; items do not repeat until the pool is exhausted, then wrap.
- Give teachers/admins visibility into bank inventory and the current rotation mapping.
- No student-facing authoring; content still comes from curriculum.

## Capabilities

### New Capabilities

- `content/question-bank-rotation`: question-bank model and ingestion, weekly per-cycle rotation anchored to Sunday early morning WIB, student-dashboard exposure of the current slice, and admin/teacher visibility.

### Modified Capabilities

None. No specs exist yet under `openspec/specs/`; this builds on the Task 1 change (`add-itp-cohort-platform`) cycle model without changing its requirements.

## Impact

- **Data**: new tables for bank items and per-cycle rotation mapping (additive).
- **Server**: bank ingestion + validation, rotation computation, extension of the student dashboard/roadmap data with the current slice, admin/teacher bank endpoints.
- **Client**: student dashboard gains a "bank materi" view for the four subjects; admin/teacher gains a bank/rotation inspector.
- **Dependency**: relies on `add-itp-cohort-platform` (cycles, enrollments, Day 1, WIB helpers).
- **Blocked input**: the three curriculum documents (the actual bank) are not yet provided; ingestion schema and mapping must be finalized against them.
