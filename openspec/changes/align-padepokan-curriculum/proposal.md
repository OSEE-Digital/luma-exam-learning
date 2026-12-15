## Why

The curriculum team has published a new blueprint, **Padepokan TOEFL: 7-Day Intensive Bootcamp**, which reframes the existing WIKI 7-day cohort into three pillars: Mock-up (pre-test/post-test), a Duolingo-style LMS home for Hari 1–6, and a Roblox Map for daily Fun Activities. The app already ships the WIKI flow (Task 1 cohort/roadmap/materials/quiz/vouchers/Jitsi/monitoring/payment, Task 2 question bank, Task 3 profile/quiz/chat), so the product needs a clear alignment plan that adds the blueprint's new behaviors without breaking or rewriting Tasks 1–3.

## What Changes

- Reconcile the existing WIKI Day 1–7 roadmap with the Padepokan Hari 0–7 blueprint, keeping the existing cohort, enrollment, cycle, roles, voucher, bank, quiz, profile, and payment behavior intact.
- Add **Hari 0 Pre-Test** via Mock-up with **SSO/deep link** and score sync (total score + per-subtopic scores/weak-topic tags) into the LMS, with **idempotent ingestion** and a CSV fallback.
- Add **Hari 1 Live Briefing + Diagnostic Report** and **automatic unlocking of Additional Materials** driven by Hari 0 weak topics.
- Restructure **Hari 2–6** into **5 nodes/day**: Listening 45m, Structure 45m, Written 45m, Additional Materials, and Roblox Fun Activity.
- Standardize a **45-minute session template**: video (YouTube Unlisted/Vimeo), reading/cheat sheet (web text or PDF viewer), audio/listening drill with transcript toggle, and mini-quiz (5–10 questions with auto-correction and instant explanation).
- Add **drip content locking** with a configurable policy (recommended default: completion-based) mapped onto the existing assignment model.
- Add **Roblox Fun Activity completion** via a **Redeem Code** entered from the Roblox Map (recommended MVP: redeem-code entry; full Roblox API integration deferred).
- Add **Hari 7 Post-Test** via Mock-up with **before/after score comparison (Hari 0 vs Hari 7)** and **Auto-Certificate** when progress reaches 100%.
- Reconcile **live classes**: existing Jitsi (WIKI) vs blueprint **Zoom** for Hari 1 Live Briefing and Hari 3 & 6 Mentor Check-up; keep a provider abstraction with a documented default.
- Keep all changes additive and backward-compatible; existing `add-itp-cohort-platform`, `add-question-bank-rotation`, and `add-profiles-quiz-support-chat` changes are not modified.

## Capabilities

### New Capabilities

- `diagnostic/pre-test-sync`: Hari 0 Pre-Test deep link and score/weak-topic synchronization from the Mock-up system into the LMS, with recommended API/webhook transport and CSV fallback.
- `diagnostic/report-and-remedial`: Hari 1 Live Briefing and Diagnostic Report, and automatic unlocking of Additional Materials based on weak topics.
- `learning/daily-node-structure`: Hari 0–7 blueprint structure, Hari 2–6 five-node day, and the 45-minute mixed-media session template.
- `learning/drip-content`: Drip content locking for Hari 2–6 nodes with configurable completion-based (recommended) or time-based policy.
- `engagement/roblox-redeem`: Roblox Fun Activity node completion via Redeem Code entry from the Roblox Map.
- `assessment/post-test-certificate`: Hari 7 Post-Test ingestion, Hari 0 vs Hari 7 comparison graph, and automatic certificate issuance at 100% progress.
- `live-class/mentor-checkups`: Hari 1 Live Briefing and Hari 3 & 6 Mentor Check-up scheduling/attendance, reconciling Jitsi with the blueprint's Zoom requirement.

### Modified Capabilities

None. There are no specs under `openspec/specs/`; this change adds blueprint-alignment specs and relies on the existing Task 1–3 changes without altering their requirements.

## Impact

- **Data**: additive tables/columns for diagnostic scores and weak-topic tags, daily node progress, drip-policy config, Roblox redeem codes/redemptions, post-test comparison/certificates, and mentor check-up sessions; existing cohort, enrollment, materials, quizzes, vouchers, bank, and profile data remain intact.
- **Server**: diagnostic sync endpoint/ingestion (API/webhook or CSV), remedial unlock logic, node/drip gating, redeem-code verification, certificate generation, and live-session provider abstraction (Jitsi default; Zoom adapter open question).
- **Client**: Duolingo-style Hari 1–6 home with daily nodes, 45-minute session player (video, reading/PDF, audio + transcript toggle, mini-quiz), diagnostic report screen, before/after chart, certificate view, Roblox redeem input, and mentor check-up join flow.
- **External services**: Mock-up system (deep link + sync), Roblox Map (redeem-code source), video provider (Jitsi existing vs Zoom blueprint), plus existing lynk.id/osee.co.id integrations.
- **Compatibility**: WIKI Day 1–7 routes and Task 1–3 flows remain available; blueprint views layer onto the existing roadmap read model. Existing changes and application code are not modified by this proposal.

## Recommended Defaults for Open Decisions

- **Score sync transport**: recommended **API/webhook** with an idempotency key, plus **CSV import** as an operational fallback for the pilot.
- **Node granularity**: recommended **1 node = 45-minute mixed-media session** built from the standard template (video + reading/cheat sheet + audio drill + mini-quiz) rather than separate sub-nodes.
- **Roblox Redeem Code MVP**: recommended **teacher/admin-issued code validated by the LMS** entered by the student, marking the Fun Activity node complete; direct Roblox integration is deferred.
- **Drip content policy**: recommended **completion-based** unlocking (previous node/day complete → next unlocks) with a daily 00:00 WIB override configurable per cycle.
- **Live class provider**: recommended **provider abstraction with Jitsi as the existing default** and Zoom as a configurable adapter once credentials/requirements are confirmed.

## Open Questions

- **Sync contract**: exact API/webhook payload, auth/signature, subtopic naming, and whether Mock-up can push weak-topic tags or only raw per-subtopic scores; who owns CSV schema if the pilot uses fallback.
- **Node granularity**: confirm "1 node = 45 minutes mixed-media" versus splitting into sub-nodes (video/reading/audio/quiz) for progress tracking.
- **Drip policy**: confirm completion-based default versus fixed daily 00:00 WIB release, and whether Hari 1 diagnostic report is prerequisite for Additional Materials.
- **Roblox MVP**: confirm redeem-code ownership/format, single-use semantics, and whether code is per-student or per-cohort/day.
- **Zoom vs Jitsi**: confirm whether Zoom is mandatory for Hari 1/3/6, who provisions Zoom accounts/links, and whether existing Jitsi attendance remains authoritative during transition.
- **Certificate rules**: confirm certificate template/fields, signatory, and whether 100% progress includes Hari 0/7 Mock-up and live attendance.
- **Blueprint day mapping**: confirm how WIKI Day 1–7 maps to Hari 0–7 (e.g., whether Hari 0 is pre-cycle and Hari 7 post-test replaces the existing Day 6 Post-Test / Day 7 official test slot).
