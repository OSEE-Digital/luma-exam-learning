## 1. Ingestion & Model

- [x] 1.1 Normalized bank-item schema + fail-closed validator (`server/bank.js`)
- [x] 1.2 Imported 651 TOEFL ITP questions from `osee-question-bank-handoff.zip` → normalized seed (`content/bank/seed-toefl-itp.json`) + importer (`scripts/import-bank.mjs`); listening audio (117 mp3) self-hosted in `content/bank/audio`
- [x] 1.5 Audio: `GET /api/bank/audio/:file` (auth, MP3) + `audioUrl` in payload; audio player in Bank & Quiz session
- [x] 1.6 Imported supplementary material banks into `bank_materials` (grammar 75, lesson 63, vocabulary 479, strategy 32, video 12, writing 12, listening 15, pronunciation 258, speaking 33, band 30, diagnostic 70 = **1.079**) → `content/bank/seed-materials.json` + `scripts/import-bank-materials.mjs`
- [x] 3.4 "Bank Materi" tab in student Bank page (kind tabs + cards + detail modal) via `GET /api/bank/materials` & `GET /api/bank/materials/:kind` (enrolled murid only)
- [x] 1.7 Imported paper tests (Paket 1–3 + Pre/Post-test + miniTOEFL) → **617** new questions (`content/bank/seed-paper-tests.json`): listening 169 (with audio), structure 49, written 140, reading 259; **28** audio files added; PETERSON & TOEFL-like skipped (scanned PDFs, no text layer)
- [x] 1.3 Additive tables `question_bank` + `question_rotation`
- [x] 1.4 Admin import endpoint + reject malformed items (real seed imported; malformed rows skipped)

## 2. Rotation Engine

- [x] 2.1 Sunday-00:00-WIB anchor + `rotationWeek(ms)` (`server/bank.js`)
- [x] 2.2 Subject-partitioned disjoint windows, exhaust-before-wrap
- [x] 2.3 Map the active rotation to the 7-day roadmap self-learning days (bank counts + link surfaced per day)
- [x] 2.4 Tests: stable within cycle, changes next cycle, boundary formula

## 3. Student Exposure

- [x] 3.1 `GET /api/bank/slice` grouped per subject; never returns the whole bank
- [x] 3.2 Bank page (`#/bank`) with empty state + start-quiz CTA
- [x] 3.3 Gate to enrolled students (`NOT_ENROLLED`)

## 4. Admin Visibility

- [x] 4.1 `GET /api/admin/bank/rotation` (counts + windows) and admin import
- [x] 4.2 Bank/rotation inspector + import + question list/delete UI (subject tabs, search, pagination) in the admin console
- [x] 4.3 Tests: student denied import, counts, rotation endpoint

## 5. Verification & Docs

- [x] 5.1 `openspec validate` + native `node --test`
- [x] 5.2 Document the ingestion schema (`docs/question-bank-ingestion.md`)
- [x] 5.3 Recorded defaults: Sunday 00:00 WIB boundary + global per-cycle scope (documented in `docs/question-bank-ingestion.md`; adjustable)
