# Question bank ingestion

Task 2 bank soal uses a normalized, subject-tagged store (`question_bank`) that feeds the weekly rotation and the Quizizz-style quiz session. The original 3 curriculum documents are not yet imported; use the import path below once they are available.

## Bank item payload

Each item is stored with a `subject` and a JSON `payload` that is a standard question object (same shape the grader understands):

```json
{
  "kind": "choice",
  "prompt": "The library closes ___ 9 p.m. on weekdays.",
  "options": ["at", "in", "on", "by"],
  "accepted": ["at"],
  "explanation": "‘At’ is used with clock times."
}
```

- `subject` ∈ `listening` | `structure` | `written` | `reading`
- `options` 2–6 strings; `accepted` must contain exactly one option (the key); `explanation` optional.

## Import

Admin API: `POST /api/admin/bank/import` (admin only)

```json
{
  "items": [
    {
      "subject": "reading",
      "payload": {
        "kind": "choice",
        "prompt": "...",
        "options": ["A", "B", "C", "D"],
        "accepted": ["A"],
        "explanation": "..."
      }
    }
  ]
}
```

Responds `{ "created": <count> }`. Invalid items are skipped (fail-closed). The Admin console has a **Bank** tab with a textarea that accepts `[{ "subject", "prompt", "options", "accepted", "explanation" }]` and maps it to the shape above.

## Weekly rotation

- Boundary: **Sunday 00:00 Asia/Jakarta (WIB)**. `rotationWeek(ms)` is computed in `server/bank.js` against a fixed Sunday epoch.
- Per subject: bank rows are ordered by `id`; a window of **20** items is taken starting at `offset = (rotationWeek * 20) % total`, wrapping. Consecutive weeks are disjoint until the pool is exhausted, then wrap.
- A cycle (week) sees the same slice for the whole week; the next week advances.
- `GET /api/bank/slice` (enrolled murid) returns the current window grouped by subject; `GET /api/admin/bank/rotation` returns counts and window ids.

## Decisions (defaults, adjustable)

- Rotation boundary: **Sunday 00:00 WIB** (`rotationWeek` in `server/bank.js`).
- Rotation scope: **global per cycle** — all students in a cycle share the same rotated slice.
- Window: 20 items per subject; disjoint until the pool is exhausted, then wrap.

## Seed source

- Imported from `osee-question-bank-handoff.zip` → normalized to
  `content/bank/seed-toefl-itp.json` (**651 TOEFL ITP** items: reading 268,
  structure 166, written 58, listening 159).
- Import / replace: `node scripts/import-bank.mjs [--replace]` (validates and
  deduplicates by content hash).
- **Supplementary material banks** → `content/bank/seed-materials.json`
  (**1.079** items across 11 kinds: grammar 75, lesson 63, vocabulary 479,
  strategy 32, video 12, writing 12, listening 15, pronunciation 258,
  speaking 33, band 30, diagnostic 70). Import / replace:
  `node scripts/import-bank-materials.mjs [--replace]`.
- Student Bank page has two tabs: **Bank Soal** (rotating ITP questions) and
  **Bank Materi** (`GET /api/bank/materials`, `GET /api/bank/materials/:kind`;
  enrolled murid only) with kind filter, cards, and a detail modal.
- **Listening audio**: 117 mp3 (28 MB) from the handoff are self-hosted in
  `content/bank/audio/`; each listening item has
  `payload.audioUrl = /api/bank/audio/<file>.mp3` (served by
  `GET /api/bank/audio/:file`, auth required). Bank & Quiz render an audio
  player; listening prompts are the question text (no transcript).
- **Paper tests** (Paket 1–3, Pre/Post-test, miniTOEFL) parsed from
  `MATERIALS/` → `content/bank/seed-paper-tests.json`: **617** items
  (listening 169 with audio, structure 49, written 140, reading 259) + **28**
  audio files copied into `content/bank/audio/`. Parsers:
  `scripts/parse-pakets.py`, `scripts/parse-diagnostics.py`; import with
  `node scripts/import-bank.mjs content/bank/seed-paper-tests.json`.
- Total `question_bank` after handoff + paper tests: **1.268** (listening 328,
  structure 215, written 198, reading 527); `content/bank/audio` 145 files
  (~109 MB).
- PETERSON tests and the TOEFL-like sample were skipped (scanned PDFs without
  a text layer); `content/bank/seed-peterson.json` is empty.
- Other test types (iBT/IELTS/TOEIC) and supplementary banks in the handoff are
  not imported (ITP cohort only).
- The Gemini curriculum overview link was not accessible without sign-in;
  per-day topic mapping may be refined once exported.
