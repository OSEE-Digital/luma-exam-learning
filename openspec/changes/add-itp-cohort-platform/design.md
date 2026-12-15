## Context

The current app (see `proposal.md` and the repo) is an Express 5 + `node:sqlite` + React 19 single-origin SPA with cookie sessions, a server-authoritative grading engine (`server/learning.js`, `server/grading.js`) that already provides **attempt snapshots**, **idempotent answer receipts**, and **fail-closed content validation** (`server/content-validation.js`, `server/audio.js`), plus a multi-exam content registry (`server/catalog.js`) and an A1 legacy archive. Constraints that shape this design: mobile-first and light, additive SQLite migrations that preserve existing users/progress, the existing security posture (scrypt, hashed sessions, rate limits, Helmet CSP, origin guard), and Indonesian UI. The target is the ITP cohort described in `docs/WIKI.md`.

## Goals / Non-Goals

**Goals:**

- Add roles, weekly cycles, the 7-day roadmap, teacher-authored materials + ITP quizzes with assignment, osee.co.id vouchers, in-app VC, teacher monitoring, and paid registration.
- **Reuse** the existing attempt/receipt/snapshot/grading engine for quizzes rather than re-implementing question delivery.
- Keep all schema changes additive; existing users become `murid` with no cycle until enrolled.
- Preserve the mobile-light requirement for every new surface (roadmap, quiz, voucher, VC).

**Non-Goals:**

- Full ITP exam simulation, official score conversion, or writing/speaking auto-scoring.
- A native mobile app.
- Complex billing (multi-currency, proration, deep refund workflows) beyond the four order states.
- Removing or rewriting the existing iBT/TOEIC/IELTS content or the XP/hearts/streak engine (retained, out of the cohort flow).

## Decisions

1. **Roles on the existing user table.** Add `users.role` (`murid|guru|admin`, default `murid`) and `users.teacher_id`; extend `safeUser` to include role; add authorization middleware. _Alternative:_ separate per-role tables — rejected (breaks the single session model and bloats auth).
2. **Weekly cycles + immutable Day 1.** New `cycles` (Day 1 = Monday WIB) and `enrollments` (student, cycle, teacher, `day1_date` written once, not updatable). Cutoff: payment confirmed `≤ Sunday` → next Monday; after Sunday → following week. _Alternative:_ rolling 7 days per user — rejected because WIKI mandates shared Monday cohorts and live classes.
3. **Roadmap as a derived read model.** Compute the Day 1–7 view from `enrollment.day1_date` + current WIB date (`studyDay`-style) + assignments + completion events, rather than storing 7 rows per student. _Alternative:_ materialized day rows — rejected (duplication and drift).
4. **Quizzes reuse the attempt engine.** Quizzes use the existing `attempts`/`answer_receipts`/snapshot flow and `gradeAnswer`; add `section` (Listening / Structure & Written Expression / Reading), `time_limit`, and timer-expiry auto-submit. _Alternative:_ standalone quiz tables — rejected (loses idempotency, snapshot immutability, and grading reuse).
5. **Materials separate from quizzes.** New `materials` (`text|video|audio`, with `section`) and `assignments` (cycle/day/student → material or quiz). Audio reuses the digest-addressed WAV store; video is an external URL reference. _Alternative:_ cram materials into the question model — rejected (different media, different lifecycle).
6. **Video conference via embedded Jitsi Meet.** One room per `class_session` (Day 1/3/5), embedded as an iframe with audio/video, screen share, and chat; a server-recorded join marks attendance. Requires adding the VC domain to CSP `frame-src`/`connect-src` while keeping the origin guard. _Alternatives:_ self-hosted LiveKit/Jitsi (more control, more ops cost); Daily/Whereby/Agora (paid) — rejected against the "free + light on mobile" constraint, with self-hosted Jitsi kept as an escape hatch.
7. **Payments via lynk.id with idempotent webhook.** Registration creates a pending account + `orders` row; a signed, idempotent webhook (dedup by provider event id) flips the order to `paid` and triggers enrollment. _Alternative:_ manual admin payment confirmation — kept as an MVP fallback if the provider contract is delayed.
8. **Voucher codes treated as secrets.** Store codes access-controlled and never in public projections; `Kadaluarsa` is derived from the expiry date; `Dipakai` is an explicit admin/teacher mark (future osee.co.id callback optional). Expiry for the Official voucher = `day1_date + 30 days`.
9. **Teacher monitoring as a scoped aggregate.** A read model joins `enrollments` (by `teacher_id`) with assignments/completion, quiz attempts, `attendance`, and `voucher_grants`; every query is teacher-scoped.
10. **Role- and cycle-aware routing.** After auth: `murid`→roadmap, `guru`→monitoring, `admin`→console. The legacy multi-exam practice surfaces move behind an explicit "Latihan" entry and are not part of the cohort flow.

## Risks / Trade-offs

- **VC free-tier limits and mobile performance at scale** → start with embedded Jitsi, validate on a small pilot, keep self-hosted Jitsi as the documented fallback.
- **Attendance spoofing (client claims presence)** → record join server-side, treat as "joined" (not measured duration); add Jitsi event callbacks later if duration proof is required.
- **Payment webhook forgery / duplication** → verify provider signature, dedup by event id, reject unknown events, store raw event ids.
- **Voucher code leakage** → owner-scoped reads, strip from all public projections, admin audit trail.
- **Large scope (8 capabilities)** → implement in slices with Modul 1+2 first; specs are already split per capability so slices ship independently.
- **CSP tightening vs VC embed** → explicit per-provider allowlist; keep the JSON mutation origin guard intact.
- **Timezone/day-boundary bugs** → all cycle math in Asia/Jakarta (WIB), consistent with existing `studyDay`.
- **Legacy gamification confusion** → keep the engine but hide XP/hearts/streak from the cohort surfaces until a product decision is made.

## Migration Plan

- Additive migrations only: new tables (`cycles`, `enrollments`, `class_sessions`, `attendance`, `materials`, `quizzes`, `assignments`, `vouchers`, `voucher_grants`, `orders`) and `ALTER users ADD role DEFAULT 'murid'`, `teacher_id`, `payment_status`. Existing users/progress remain valid; legacy A1 access preserved.
- New configuration: payment provider credentials + webhook secret, VC domain for CSP, osee.co.id link/guide text.
- Deploy order: schema → roles/auth → cycles/enrollment → roadmap read → materials/quizzes → vouchers → VC → teacher monitoring → payment webhook. Each slice is feature-flag/role-gated so partially deployed slices stay hidden.
- Rollback: additive migrations keep older code runnable; disable new role-gated surfaces via flag. No destructive changes to existing tables beyond new nullable/defaulted columns.

## Open Questions

- Exact lynk.id API/signature and webhook payload contract (provider docs not yet available) — needed before the payment slice, does not change the specs.
- Whether `osee.co.id` can report "voucher used" back via callback, or usage stays a manual mark.
- Pilot sizing to confirm free-tier VC limits for the expected class size.
- Whether cohort students should still see XP/hearts/streak, or a simplified day-progress indicator only.
