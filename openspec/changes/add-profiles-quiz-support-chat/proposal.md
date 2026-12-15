## Why

Task 3 strengthens motivation and support for the ITP cohort: learners and teachers want a personal identity (nickname + avatar), a fun Quizizz-style way to learn from the question bank, and a direct channel to report problems. Today the app has no avatar, no dedicated quiz experience, and no in-app way to reach a teacher/admin when something breaks.

## What Changes

- Let students and teachers set up their profile: a nickname and a chosen **avatar character** (predefined set).
- Add a **quiz practice feature**: learn through a Quizizz-style quiz session that draws **10–20 questions per session** from the question bank (Task 2), server-graded with feedback.
- Add a **live-chat popup** for students to message a **teacher or admin** (student chooses), acting as a support bridge; optionally routed to **WhatsApp via AnyChat** using an OSEE Digital account (server-side integration).

## Capabilities

### New Capabilities

- `profile/avatar`: student/teacher nickname and avatar-character setup with validation and consistent display.
- `quiz/practice-session`: Quizizz-style, bank-sourced quiz sessions of 10–20 questions, server-graded with feedback.
- `support/live-chat`: student→teacher/admin popup chat with optional AnyChat/WhatsApp delivery, server-side and secret-safe.

### Modified Capabilities

None. No specs exist yet under `openspec/specs/`; this builds on Task 1 (roles) and Task 2 (bank) without changing their requirements.

## Impact

- **Data**: user avatar columns; quiz session tables; optional support-message records (additive).
- **Server**: profile update for nickname/avatar, quiz session + answer endpoints (reusing the attempt/receipt/snapshot/grading engine), support-message endpoint proxying to AnyChat.
- **Client**: profile editor, avatars in shell/chat/monitoring, quiz runner UI, floating support-chat popup.
- **Dependencies**: Task 1 roles; Task 2 question bank; Quizizz-style interaction model as a UX reference (`Magnis9059/quizizz_oseelearning`).
- **Security**: AnyChat/WhatsApp and OSEE Digital credentials MUST come from environment variables / secret storage, never committed. No secrets in specs or code.
- **Blocked input**: profile screenshots/avatar assets and UI references were shared as large images; AnyChat API contract and the actual sender account/number must be supplied securely out-of-band.
