## Context

The repository is an Express 5 + `node:sqlite` + React 19 single-origin SPA with server-authoritative grading (`server/learning.js`, `server/grading.js`), cookie sessions, additive SQLite migrations, and WIB (`Asia/Jakarta`) cycle helpers in `server/cohort.js`. Three existing changes already define the baseline: `add-itp-cohort-platform` (Task 1: roles, Monday cycles, 7-day roadmap, materials/ITP quiz, osee vouchers, Jitsi live class, teacher monitoring, lynk.id payment), `add-question-bank-rotation` (Task 2: normalized bank + Sunday 00:00 WIB rotation + bank materials), and `add-profiles-quiz-support-chat` (Task 3: profile, quiz session, support chat). `docs/WIKI.md` remains the north-star for the original cohort flow.

The new **Padepokan TOEFL: 7-Day Intensive Bootcamp** blueprint alters the student experience around three pillars — Sistem Mock-up, Duolingo-style LMS, Roblox Map — while reusing the same cohort/content/quiz substrate. This design reconciles the two models additively and leaves existing changes untouched. See `proposal.md` for motivation and the spec files under `specs/` for behavior contracts.

## Goals / Non-Goals

**Goals:**

- Layer the Hari 0–7 blueprint onto the existing cycle/roadmap read model without breaking WIKI Day 1–7 routes, Task 1–3 data, or existing progress.
- Reuse existing materials, quizzes, question bank/materials, vouchers, roles, and monitoring wherever the blueprint asks for similar behavior.
- Make open blueprint decisions (sync transport, node granularity, Roblox MVP, drip policy, live provider) implementable behind explicit defaults and adapters.
- Keep all schema changes additive and all new surfaces mobile-light and server-authoritative.

**Non-Goals:**

- Rewriting or removing the WIKI Day 1–7 roadmap, voucher flow, Jitsi class, bank rotation, or Task 3 features.
- Direct Roblox API integration, real-time adaptive difficulty, or advanced analytics in this change.
- Changing existing payment/provider contracts (lynk.id, `osee.co.id`) beyond consuming Mock-up results.
- A native mobile app or a general-purpose LMS authoring overhaul; node content reuses existing authoring where possible.

## Decisions

1. **Blueprint layer over the existing roadmap read model.** Keep stored cycle/enrollment/`day1_date` and existing day keys; extend the roadmap read model with blueprint day keys `hari0`–`hari7` and node states rather than creating a parallel cohort model. _Alternative:_ separate Padepokan tables per day — rejected (duplicates cycles/enrollments and risks drift). Recommended mapping: Hari 0 Pre-Test attaches to the existing Day 1 Mock-up voucher/pre-test window; Hari 1 Live Briefing + Diagnostic maps to the existing Day 1 VC slot; Hari 2–6 nodes layer onto existing self-learning days and question-bank slices; Hari 3 & 6 check-ups add session slots (the existing Day 5 Jitsi session is retained but not required for blueprint progress pending confirmation); Hari 7 Post-Test layers onto the existing Day 6 Post-Test/Day 7 official-test area while retaining the official `osee.co.id` voucher. The mapping is configuration-driven so it can be adjusted without schema rework.
2. **Feature-gated rollout per cycle.** Each blueprint capability sits behind a cycle-level/setting flag; a cycle can run legacy WIKI views, Padepokan views, or both during transition. Existing routes remain default-compatible. _Alternative:_ hard cutover — rejected (breaks in-flight Task 1–3 cohorts and pilot risk).
3. **Node model: one node = one 45-minute mixed-media session.** Nodes are derived read-model objects composed from existing material/quiz records plus a small template descriptor, not a new content store. A `blueprint_nodes` descriptor can reference existing materials, bank slices, PDF/video URLs, and mini-quizzes; node progress is stored separately per student/cycle/day/node. _Alternative:_ split each 45-minute session into video/reading/audio/quiz sub-nodes — deferred; the template keeps those parts explicit and can expose sub-progress later without changing the day structure. Mini-quiz still reuses the existing attempt/receipt/snapshot engine and question-bank items.
4. **Diagnostic sync adapter with webhook-first + CSV fallback.** Define a provider-agnostic diagnostic result contract (student identifier, cycle, assessment type `pre_test|post_test`, attempt reference, total score, per-subtopic scores, weak-topic tags). Implement an authenticated, signed webhook/API endpoint as the recommended path with idempotency keyed by `(student, assessment type, attempt reference)` and raw event dedup; implement an authorized CSV import using the same validation pipeline as the pilot fallback. _Alternative:_ CSV-only first — rejected as the primary path because it adds manual ops, but kept as fallback. SSO/deep-link launch uses the existing voucher/`osee.co.id` flow and student session auth.
5. **Diagnostic report and remedial selection as derived read models.** The report reads stored pre-test results; Additional Materials unlock is a stored event triggered when a valid report exists. Remedial selection maps weak-topic tags to a normalized topic taxonomy over existing bank materials/materials, with deterministic fallback to a general remedial set; re-sync updates the selection without clearing completion records. _Alternative:_ manual teacher assignment only — kept available, but automatic unlock is required by the blueprint.
6. **Drip policy configurable per cycle, completion-based default.** Store policy (`completion` | `time`, default `completion`) with an optional daily release time (00:00 WIB for `time`). Enforcement is server-side on node content/action endpoints, not just UI; legacy already-available content is grandfathered so drip does not retroactively hide it. _Alternative:_ global hard-coded time-based — rejected because blueprint lists both; completion-based is the recommended default and time-based is an override.
7. **Roblox Redeem Code as LMS-owned codes, no Roblox API.** Staff generate/import codes bound to intended student/cycle/day; codes are stored access-controlled (not exposed in public projections), single-use, server-validated, and redemptions are idempotent per student. Student input marks the Fun Activity node complete. _Alternative:_ direct Roblox integration — out of MVP scope. _Alternative:_ simple checklist self-mark — rejected because blueprint requires a Redeem Code proof.
8. **Comparison and certificate are server-derived and idempotent.** Post-test uses the same diagnostic sync adapter. Comparison is a read model over pre/post results with explicit missing-baseline/pending states. Progress is computed server-side from cycle completion data under the active policy; certificate issuance is triggered on progress reaching 100% and guarded by a unique `(student, cycle)` constraint. _Alternative:_ client-computed progress/certificate — rejected (tamperable).
9. **Live provider abstraction with Jitsi default, Zoom adapter configurable.** Extend existing `class_sessions` with `provider`, `external_meeting_id`, `join_url`, and session kind (`live_briefing`, `mentor_checkup`, legacy `class`). A join resolver returns the Jitsi room or Zoom URL; attendance is recorded server-side on join for both providers. Default remains Jitsi because it already exists and has CSP allowances; Zoom is enabled per session/cycle when credentials/links are provided. _Alternative:_ force Zoom immediately — rejected until account provisioning/confirmation; _Alternative:_ embed arbitrary Zoom via iframe — avoided; prefer provider join URL/redirect per provider capabilities. CSP remains allowlisted per provider.
10. **Security and roles carried forward.** Reuse existing `requireRole`/teacher scoping, owner-scoped voucher/result/code reads, signed sync and rate limits, and WIB helpers. CSV import, code management, drip policy, and certificate inspection are staff/admin-scoped; students only read their own blueprint data.

## Risks / Trade-offs

- **Day mapping ambiguity (WIKI Day 1–7 vs Padepokan Hari 0–7)** → mapping is config-driven and documented; legacy views remain available; confirm with curriculum before enabling required blueprint progress.
- **Mock-up sync contract unknown** → adapter isolates transport/payload; CSV fallback unblocks pilot; strict validation fails closed and stores no partial result.
- **Weak-topic taxonomy mismatch between Mock-up and bank/materials** → normalized topic mapping layer with fallback set; log unmapped tags for curriculum follow-up.
- **Drip policy confusion / student lockouts** → server returns clear lock prerequisites; completion default matches Duolingo-style path; admin can override per cycle; legacy content grandfathered.
- **Redeem code leakage or sharing** → codes owner-scoped, staff-managed, single-use, atomic redemption with idempotency; no codes in public projections.
- **Zoom provisioning/CSP differences** → provider abstraction + allowlisted domains; Jitsi remains working fallback; missing meeting link shows safe disabled state.
- **Certificate issuance edge cases (re-sync/progress recalculation)** → unique constraint plus recomputation; certificate state visible to staff for audit.
- **Schema/feature-flag sprawl** → additive tables, per-cycle flags, migrate slices independently; rollback by disabling flags without destructive migrations.
- **Timezone bugs** → all day/drip/release math uses existing Asia/Jakarta helpers; time-based policy explicitly anchored at 00:00 WIB.

## Migration Plan

- Additive migrations only: diagnostic results/subtopics/weak tags, Additional Materials unlock events, node template/progress records, drip policy per cycle, Roblox codes/redemptions, post-test results/comparison (derived), certificates, and session provider/kind columns (`ALTER TABLE` with defaults). Existing cycles/enrollments/materials/quizzes/vouchers/bank/progress remain untouched and readable.
- Backfill: existing cycles default to feature flag off/legacy-compatible and drip default completion; no backfill of diagnostic results or certificates.
- Deploy order: (1) schema + config/flags + sync adapter/CSV, (2) diagnostic report + remedial unlock, (3) node structure/template + drip gating, (4) Roblox redeem, (5) post-test comparison + certificate, (6) live session provider/check-up slots, (7) student/staff UI and monitoring additions. Each slice is flag-gated per cycle.
- Rollback: disable the affected per-cycle flag; additive columns/tables are harmless to older code; no destructive changes to Task 1–3 tables. Sync ingestion can be paused independently of existing voucher/payment flows.
- Verification: extend native `node --test` coverage for sync idempotency/validation, unlock rules, drip policies, redeem code atomicity, comparison states, certificate idempotency, provider join/attendance; run `openspec validate align-padepokan-curriculum --strict`.

## Open Questions

- **Sync contract**: exact Mock-up API/webhook signature/payload, subtopic field names, weak-topic tag vocabulary, and whether weak topics are pushed or derived by the LMS from subtopic scores; CSV schema owner and delivery cadence if fallback is used for the pilot.
- **Node granularity**: confirm one 45-minute mixed-media node versus exposing sub-nodes (video/reading/audio/quiz) as separate progress items; confirm whether mini-quiz is part of every subject node and how retakes count.
- **Drip policy**: confirm completion-based default versus fixed daily 00:00 WIB release for all cohorts; whether a student can start Hari 2 before Hari 1 briefing/report, and whether incomplete nodes block the next day or only the next node.
- **Roblox MVP**: confirm code ownership/format (per student vs per cohort/day), expiry, single-use versus per-attempt semantics, and whether curriculum/admin issues codes.
- **Zoom vs Jitsi**: confirm whether Zoom is mandatory for Hari 1/3/6, who provisions Zoom accounts/links, whether existing Jitsi Day 5 session remains required, and whether Jitsi attendance stays authoritative during transition.
- **Day mapping & certificate rules**: confirm the WIKI Day 1–7 ↔ Hari 0–7 mapping (especially Hari 0 before Day 1 and Hari 7 Post-Test vs existing Day 6 Post-Test/Day 7 official test), what activities constitute 100% progress, and certificate template/fields/signatory.
