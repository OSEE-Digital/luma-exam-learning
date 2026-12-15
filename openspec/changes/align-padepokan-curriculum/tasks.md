## 1. Foundation: Schema, Config & Compatibility

- [x] 1.1 Additive migration: diagnostic results/subtopic scores/weak-topic tags, Additional Materials unlock events, blueprint node descriptor/progress, drip policy per cycle, Roblox redeem codes/redemptions, certificates, and live-session provider/kind fields with defaults
- [x] 1.2 Add cycle-level blueprint feature flags and configuration (drip policy default `completion`, sync config, live provider default `jitsi`, day-mapping config) without modifying existing Task 1–3 tables/data
- [x] 1.3 Define a single WIB-aware blueprint day mapping service (`hari0`–`hari7` ↔ existing WIKI day keys) driven by config and preserving existing progress
- [x] 1.4 Config surface and `.env.example` additions for Mock-up sync secret/URL, CSV import limits, Zoom adapter settings, and feature flags
- [x] 1.5 Tests: additive migration compatibility, default flags/policy, day-mapping resolution, legacy roadmap unchanged

## 2. Hari 0 Pre-Test Sync

- [x] 2.1 Authenticated SSO/deep-link launch for Hari 0 Pre-Test from the existing Mock-up voucher flow, scoped to enrolled student
- [x] 2.2 Provider-agnostic diagnostic result validation (student, cycle, assessment type, attempt ref, total score, per-subtopic scores, weak-topic tags) with fail-closed errors
- [x] 2.3 Signed API/webhook ingestion endpoint with authenticity check, idempotency by `(student, type, attempt ref)`, raw event dedup, and rate limiting
- [x] 2.4 Authorized CSV fallback import using the same validator, per-row results/rejections report
- [x] 2.5 Tests: valid payload, invalid payload rejected, duplicate delivery idempotent, unsigned/unauthorized rejected, CSV import with mixed valid/invalid rows, existing voucher flow preserved

## 3. Diagnostic Report & Additional Materials

- [x] 3.1 Diagnostic Report read model and student view showing total score, per-subtopic scores, weak topics, and pending state
- [x] 3.2 Hari 1 view combining Live Briefing action with Diagnostic Report/pending state
- [x] 3.3 Normalized topic mapping from weak-topic tags to available bank/materials content with deterministic fallback set
- [x] 3.4 Automatic, idempotent Additional Materials unlock triggered when a valid Hari 0 result/report becomes available
- [x] 3.5 Re-sync handling: update remedial selection on corrected results without clearing completed progress
- [x] 3.6 Tests: report ownership/scoping, pending state, auto-unlock idempotency, no unlock without result, weak-topic selection + fallback, re-sync refresh

## 4. Daily Node Structure & 45-Minute Template

- [x] 4.1 Blueprint day read model exposing Hari 0–7 roles and current-day identification alongside existing roadmap data
- [x] 4.2 Hari 2–6 five-node day model (Listening, Structure, Written, Additional Materials, Roblox Fun Activity) composed from existing materials/bank slices and node descriptors
- [x] 4.3 45-minute session template validation: video (YouTube Unlisted/Vimeo), reading/cheat sheet (web text or PDF viewer), audio drill with transcript toggle, mini-quiz 5–10 questions with auto-correction and instant explanation
- [x] 4.4 Reuse existing attempt/receipt/snapshot grading engine for mini-quizzes; publish fail-closed validation for incomplete nodes
- [x] 4.5 Student Duolingo-style home for Hari 1–6 rendering day sequence, five nodes, template parts, and node progress
- [x] 4.6 Tests: day/nodes rendering and ordering, 45-min duration label, template part validation, video/PDF/audio transcript toggle, mini-quiz auto-correction + explanation, existing bank content feeding subject nodes, legacy roadmap/progress preserved

## 5. Drip Content Locking

- [x] 5.1 Per-cycle drip policy storage/API (admin-configured) with completion-based default and time-based daily 00:00 WIB option
- [x] 5.2 Server-side node access gating returning lock state and unlock prerequisite for denied direct requests
- [x] 5.3 Completion-based unlock logic (prerequisite node/day complete → next unlocks) and time-based 00:00 WIB logic
- [x] 5.4 Grandfathering for already-available legacy WIKI content/assignments so drip does not retroactively hide it
- [x] 5.5 Tests: locked direct request denied, completion unlock, incomplete prerequisite blocked, 00:00 WIB boundary before/at unlock, missing config defaults to completion, legacy content remains accessible

## 6. Roblox Fun Activity Redeem Codes

- [x] 6.1 Staff/admin redeem-code issuance/import bound to intended student, cycle, and day; access-controlled storage and listing
- [x] 6.2 Student redeem-code input on unlocked Hari 2–6 Roblox Fun Activity node with clear instructions/errors
- [x] 6.3 Server-side validation (existence, expiry, binding), atomic single-use redemption, idempotent repeated submission, cross-student rejection
- [x] 6.4 Mark Roblox node complete on valid redemption and expose status in roadmap/teacher monitoring
- [x] 6.5 Tests: valid redemption completes node, invalid/expired/unassigned rejected, duplicate submission idempotent, cross-student reuse rejected, codes not exposed outside owner/staff scopes, works without Roblox API

## 7. Hari 7 Post-Test, Comparison & Auto-Certificate

- [x] 7.1 Hari 7 Post-Test deep-link/launch reusing Mock-up access flow and diagnostic sync adapter
- [x] 7.2 Comparison read model/view for Hari 0 vs Hari 7 total and per-subtopic changes with missing-baseline and pending states
- [x] 7.3 Server-side cycle progress computation under active completion policy and automatic certificate issuance at 100% with unique `(student, cycle)` guard
- [x] 7.4 Student certificate view/download and staff visibility; ownership checks
- [x] 7.5 Tests: post-test sync + idempotency, comparison both/pending/missing baseline, certificate issued only at 100%, repeated progress events single certificate, certificate cross-student denial

## 8. Live Briefing & Mentor Check-ups

- [x] 8.1 Session kinds and scheduling for Hari 1 Live Briefing and Hari 3 & 6 Mentor Check-up on the existing class-session model, exposed from day views
- [x] 8.2 Provider abstraction/join resolver: existing Jitsi default and configurable Zoom adapter (meeting link), safe unavailable state when no join target
- [x] 8.3 Server-recorded attendance on join for both providers; reject standalone client attendance claims; surface in teacher monitoring
- [x] 8.4 CSP allowlist updates per configured provider while retaining existing security posture
- [x] 8.5 Tests: Hari 1/3/6 session exposure, Jitsi join unchanged, Zoom-configured join, missing-link disabled state, attendance recorded server-side, teacher sees attendance, unauthorized join denied

## 9. Cross-Cutting Integration & Rollback Safety

- [x] 9.1 Gate each blueprint slice by per-cycle flags and verify mixed/legacy cycle behavior
- [x] 9.2 Ensure teacher monitoring aggregates blueprint node progress, diagnostic status, Roblox completion, certificates, and check-up attendance with teacher scoping
- [x] 9.3 Verify Task 1–3 flows (roles, cycles, roadmap, materials/quiz, vouchers, Jitsi, payments, bank rotation, profile/chat/support) remain functional with blueprint enabled and disabled
- [x] 9.4 Document open-decision defaults/config keys and rollback procedure (disable flags; additive schema harmless)

## 10. Verification & Documentation

- [x] 10.1 Run `openspec validate align-padepokan-curriculum --strict`
- [x] 10.2 Run native `node --test` suite plus new blueprint tests; document any skipped env-gated tests
- [x] 10.3 Update `README.md`/docs with blueprint mapping, sync contract/CSV format, redeem-code workflow, drip config, provider config, and open questions
