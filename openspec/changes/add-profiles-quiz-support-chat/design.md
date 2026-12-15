## Context

Task 1 delivered roles (`murid`/`guru`/`admin`) and the cohort shell; Task 2 delivers the rotating question bank. The app already has a server-authoritative grading engine (`server/learning.js`, `server/grading.js`) with attempt snapshots and idempotent receipts, and a security posture (scrypt, hashed sessions, rate limits, CSP, origin guard). The Quizizz reference (`Magnis9059/quizizz_oseelearning`) is a standalone Quizizz-like app; AnyChat is a WhatsApp gateway. See `proposal.md` for motivation.

## Goals / Non-Goals

**Goals:**

- Nickname + avatar for students and teachers, displayed consistently.
- A Quizizz-style quiz session of 10–20 bank questions, server-graded with feedback.
- A student→teacher/admin support popup, deliverable to WhatsApp via AnyChat, server-side and secret-safe.

**Non-Goals:**

- Avatar image uploads (predefined character set only).
- Embedding or forking the standalone Quizizz repo; we reimplement the interaction model natively.
- Full help-desk/ticketing, chat history search, or agent dashboards.
- Storing AnyChat credentials anywhere except environment/secret storage.

## Decisions

1. **Predefined avatar set, no uploads.** Add `users.avatar_id` validated against a bundled character set (static assets). _Alternative:_ image upload — rejected (storage, moderation, mobile weight).
2. **Reimplement the quiz natively on the existing engine.** Add a `quiz_session` that selects 10–20 bank items with a stored seed, then reuse `attempts`/`answer_receipts`/snapshots/`gradeAnswer` for grading, resumability, and idempotency. Gamified UI (score, streak, per-question feedback; power-ups as progressive enhancement) follows the Quizizz reference. _Alternative:_ iframe/embed of the Magnis app — rejected (separate auth/data, duplicate engine).
3. **Support chat is a server-side proxy.** `POST /api/support/messages` validates the student, resolves the recipient (chosen teacher or admin), optionally persists a minimal record, and forwards to AnyChat's WhatsApp API using env credentials; the client never sees secrets. Recipient teacher = the student's assigned teacher (from enrollment) or a fallback admin. _Alternative:_ client-side WhatsApp link — rejected (no routing/selection or audit; leaks number).
4. **Secret management.** AnyChat/OSEE account credentials and sender number are read from environment variables (e.g., `ANYCHAT_*`), never committed; document them in an `.env.example` with placeholders only. A `.env` is git-ignored.
5. **Abuse & privacy.** Auth required, per-user rate limit, sanitize content, avoid logging message bodies/PII by default; optional minimal transcript retention behind config.

## Risks / Trade-offs

- **AnyChat API unknown** → abstract behind a small adapter; ship with a no-op/fallback that still captures the message until the contract is provided.
- **Avatar asset sourcing/weight** → use a small, optimized character set; lazy-load.
- **Quiz fairness/duplication** → seed + bank rotation (Task 2) + no-repeat within a session; validate 10–20 bound.
- **Spam/PII in chat** → rate limit, length caps, no body logging, configurable retention.
- **Secrets leaked via logs/client** → server-only env access, redact in logs, never send to client; rotate any credential shared outside the secret store.

## Migration Plan

- Additive: `users.avatar_id`; `quiz_sessions`; optional `support_messages`. Existing flows untouched.
- Config: `ANYCHAT_*` env vars + `.env.example` placeholders; no secrets in tracked files.
- Rollback: feature-flag the chat and quiz surfaces; avatar defaults when unset.

## Open Questions

- AnyChat API contract, sender account, and target WhatsApp number — provide **securely via environment variables** (do not paste secrets in chat or commit them).
- Avatar character asset set (art/sprites) and the exact list/ids.
- Whether support chats are stored (and retention) or ephemeral.
- Exact quiz session bound (10–20) and whether power-ups/leaderboard are in scope for v1.
- Whether the recipient is always the assigned teacher, or any teacher/admin, and how offline recipients are handled.
