# Padepokan TOEFL blueprint (alignment)

Layer added on top of the WIKI cohort flow without breaking Tasks 1–3. Source: curriculum team's "Padepokan TOEFL — 7-Day Intensive Architecture".

## Day mapping (config-driven default)

- **Hari 0 Pre-Test** overlaps the existing Day 1 mock-up/voucher window.
- **Hari 1 Live Briefing + Diagnostic Report** overlaps the Day 1 VC slot.
- **Hari 2–6** layer onto existing self-learning days (5 nodes/day).
- **Hari 7 Post-Test + Certificate** layers onto the Day 6/7 post-test area.
- Mapping helper: `hariFromDayNumber` / `dayNumberForHari` in `server/blueprint.js`.
- Enabled per cycle: `PATCH /api/admin/cycles/:cycleId/blueprint` with
  `{ enabled, drip_policy, live_provider }`.

## Sync contract (Hari 0 Pre-Test / Hari 7 Post-Test)

- Webhook: `POST /api/blueprint/sync`, header `x-blueprint-sync-secret`
  must equal `BLUEPRINT_SYNC_SECRET` (503 if unset, 401 if mismatch).
- Body: `{ eventId?, userId | email, assessmentType: "pre_test" | "post_test",
attemptRef, totalScore?, subtopics?: {key:number}, weakTopics?: string[],
cycleId? }`.
- Idempotent by `eventId` and `(user, assessmentType, attemptRef)`.
- Invalid payloads fail closed (400). Pre-test triggers Additional Materials
  unlock mapped from weak topics to `bank_materials` (deterministic fallback).
- CSV fallback: `POST /api/blueprint/sync/csv` (admin) with
  `{ csv: "email,assessmentType,attemptRef,totalScore[,subtopicsJson][,weakTopicsJson]" }`
  — returns `{ accepted, rejected:[{row,error}] }`.
- Deep-link launch: `GET /api/blueprint/pre-test/launch`,
  `GET /api/blueprint/post-test/launch` → `{ assessmentType, url }`.

## Student endpoints

- `GET /api/blueprint` — enabled flag, config, current Hari.
- `GET /api/blueprint/diagnostic` — pre/post results, weak topics, unlocked materials.
- `GET /api/blueprint/days`, `GET /api/blueprint/days/:hari/nodes` (2..6).
- `POST /api/blueprint/nodes/:day/:node/complete` (roblox must use redeem).
- `GET /api/blueprint/template` — 45-min template parts (video, reading, audio, quiz).
- `GET /api/blueprint/comparison`, `/completion`, `/certificate`.
- `GET /api/blueprint/sessions`, `POST /api/blueprint/sessions/:id/join`.
- `GET /api/blueprint/roblox`, `POST /api/blueprint/roblox/redeem`.

## Drip content

- Per-cycle policy: `completion` (default) or `time` (00:00 WIB release).
- Completion: Hari 2 requires a pre-test result; Hari N (3–6) requires all 5
  nodes of Hari N-1 complete. Locked requests return `403 {code:"LOCKED"}`.

## Roblox redeem codes

- Staff: `POST /api/blueprint/redeem-codes` (bound to student/cycle/day 2..6,
  optional expiry), `GET /api/blueprint/redeem-codes`.
- Student: `POST /api/blueprint/roblox/redeem {code}` → validates ownership,
  day lock, expiry; single-use idempotent; marks the Roblox node complete.

## Post-test comparison & certificate

- Comparison: pre vs post total/subtopics deltas, pending/missing-baseline states.
- Progress = 27 items: pre-test (1) + post-test (1) + 25 nodes (5 nodes × Hari 2–6).
- Certificate auto-issued at 100%, unique per `(student, cycle)`; view via
  `GET /api/blueprint/certificate`; staff list `GET /api/blueprint/certificates`.

## Live sessions

- `blueprint_sessions` kinds: `live_briefing` (Hari 1), `mentor_checkup` (Hari 3/6).
- Provider: Jitsi default (`VC_DOMAIN`, default `meet.jit.si`) or `zoom`
  (requires `joinUrl`; missing link returns `409 UNAVAILABLE`).
- Attendance recorded server-side on join; staff endpoint
  `GET /api/blueprint/sessions/:id/attendance`.
- CSP allows `VC_DOMAIN` and `https://*.zoom.us` (frame/connect).

## Teacher monitoring

- `GET /api/teacher/blueprint/:enrollmentId` (guru/admin, teacher-scoped):
  diagnostic pre/post, node progress, Roblox days, certificate, check-up attendance.

## Config / env

- `BLUEPRINT_SYNC_SECRET`, `MOCKUP_URL`, `VC_DOMAIN`, `ZOOM_ACCOUNT_ID`.
- Rollback: set the cycle's blueprint `enabled=0`; all schema changes are additive.

## Open questions (recommended defaults implemented)

- Sync: API/webhook primary + CSV fallback (contract above to confirm with Mock-up).
- Node: 1 node = 45-min mixed-media session.
- Roblox: LMS-issued Redeem Code MVP (no Roblox API).
- Drip: completion-based default; time-based override at 00:00 WIB.
- Live provider: Jitsi default; Zoom configurable per cycle/session.
