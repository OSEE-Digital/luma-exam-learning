## 1. Profile & Avatar

- [x] 1.1 `users.avatar_id` + predefined avatar set (placeholder ids)
- [x] 1.2 Profile identity update (name + `avatarId`) with validation
- [x] 1.3 Surface the avatar in shell, teacher monitoring, and chat
- [x] 1.4 Profile identity editor (`#/profile-edit`)
- [x] 1.5 Tests: valid update, invalid avatar rejected, per-user isolation

## 2. Quiz Practice Session

- [x] 2.1 `quiz_sessions` drawing 10–20 `question_bank` items
- [x] 2.2 Idempotent answer receipts + resume
- [x] 2.3 Quizizz-style runner UI (`#/quiz-session`)
- [x] 2.4 End-of-session score + per-question review
- [x] 2.5 Tests: 10–20 bound, bank-sourced, server grading, idempotency, `BANK_INSUFFICIENT`

## 3. Support Live-Chat

- [x] 3.1 `POST /api/support/messages` (auth, recipient/body validation, unknown-key reject)
- [x] 3.2 Server-side AnyChat adapter (`ANYCHAT_SEND_URL`/`ANYCHAT_API_KEY`/`ANYCHAT_TO`), placeholders in `.env.example`
- [x] 3.3 Recipient role + WhatsApp forward; delivery status returned
- [x] 3.4 Student floating chat popup (`ChatWidget`)
- [x] 3.5 Retention toggle (`SUPPORT_RETENTION=off` disables persistence; default persists)
- [x] 3.6 Tests: 401, validation, env-unset `skipped` + persisted

## 4. Verification & Docs

- [x] 4.1 `openspec validate` + native `node --test`
- [x] 4.2 `.env.example` placeholders for AnyChat
- [x] 4.3 README documents bank/quiz/avatar/chat foundations
- [x] 4.4 Security review: credentials env-only, never sent to client or committed
