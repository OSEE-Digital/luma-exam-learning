## Why

The `luma-exam-learning` repo today is a self-serve practice app for multiple exams (ITP/iBT/TOEIC/IELTS) with a single implicit user role, a per-course lesson path, and no cohort structure, teacher, payment, voucher, or live-class capability. `docs/WIKI.md` sets the new product direction: a **7-day TOEFL ITP cohort service**. Students register and pay, are placed in a weekly cycle (Day 1 = Monday, WIB), follow a Day 1–7 roadmap that mixes assigned self-learning (text/video/audio/ITP-format quiz) with live video-conference classes, and consume `osee.co.id` vouchers for the mock test (Day 1) and the official TOEFL ITP test (Day 7). Teachers need a monitoring dashboard; admins need user/cycle/voucher management. This change turns the existing practice engine into a deliverable cohort service.

## What Changes

- Introduce roles **Murid / Guru / Admin** with role-aware login, profile, navigation, and authorization boundaries.
- Introduce **weekly learning cycles**: 1 cycle = 7 working days, **Day 1 = Monday (WIB)**; students registering after Sunday are assigned to the next week; Day 1 date is recorded automatically (basis for voucher expiry).
- Add the student **7-Day Roadmap** as the primary student view: Day 1 Mockup + VC, Day 2 self-learning (4 subjects), Day 3 VC + self-learning, Day 4 self-learning, Day 5 VC + self-learning, Day 6 Post-Test, Day 7 Official TOEFL ITP test.
- Add **curriculum authoring & assignment**: text / video / audio materials plus **ITP-format quizzes** (A–D options, sections Listening / Structure & Written Expression / Reading, timer, post-quiz feedback), authored and assigned by teachers per cycle/day/student.
- Add **voucher subsystem for `osee.co.id`**: two voucher types per student (Mockup, Official), copyable codes, automatic expiry (official = Day 1 + 30 days) with status **Aktif / Sudah Dipakai / Kadaluarsa**, direct link + entry guide; admin stock upload, assignment, and usage/expiry monitoring.
- Add **in-app video conference** for Day 1 / Day 3 / Day 5 (audio/video, screen share, chat) with **automatic attendance** recording.
- Add a **teacher monitoring dashboard**: students in the active cycle with per-day status (materials completed, quiz scores, VC attendance, voucher claim status).
- Add **registration & payment via lynk.id** that gates enrollment.
- **BREAKING**: student landing becomes the role/cycle-aware 7-Day Roadmap; navigation and dashboards are role-specific. Existing multi-exam surfaces (iBT/TOEIC/IELTS) and XP/hearts/streak gamification are retained only as reusable practice substrate and are not part of the ITP cohort flow (see Non-goals and Design open decisions).

## Capabilities

### New Capabilities

- `identity/roles`: user roles (Murid/Guru/Admin), role-aware authentication, profile, and authorization boundaries.
- `billing/registration-payment`: registration gated by lynk.id payment with idempotent order and webhook handling.
- `learning/cycle-enrollment`: 7-day cycle model, Monday-start assignment (post-Sunday → next week), automatic Day 1 recording, teacher pairing.
- `learning/seven-day-roadmap`: student Day 1–7 roadmap view, per-day content and completion tracking.
- `curriculum/materials-and-quiz`: text/video/audio materials plus ITP-format quizzes (sections, A–D, timer, feedback) authored and assigned by teachers.
- `voucher/osee-vouchers`: voucher inventory, assignment to students, expiry rules, status lifecycle, copy/link UX, and admin management.
- `live-class/video-conference`: in-app video conference sessions on Day 1/3/5 with audio/video, screen share, chat, and attendance capture.
- `teacher/monitoring`: teacher dashboard aggregating per-student, per-day progress, quiz scores, attendance, and voucher status.

### Modified Capabilities

None. There are no existing specs under `openspec/specs/`; the current app behavior is not yet spec'd. Existing behavior is reused where noted in Design.

## Impact

- **Data**: new tables `cycles`, `enrollments`, `class_sessions`, `attendance`, `materials`, `quizzes`, `assignments`, `vouchers`, `voucher_grants`, `orders`; `users` gains `role`, `teacher_id`, payment fields (additive migration; existing progress preserved).
- **Server**: new role-aware modules and rough API additions (roadmap, materials, quizzes with timer, vouchers, class sessions/attendance, teacher/admin management, payment webhook); reuse `grading.js`, `learning.js` attempt/receipt/snapshot engine for quizzes; CSP changes for the embedded VC provider.
- **Client**: role-based shells and pages — student (roadmap, materials, quiz runner, voucher, join class), teacher (monitoring, material authoring, assignment, class control), admin (users, cycles, vouchers); hash router becomes role- and cycle-aware.
- **External services**: lynk.id (payments), `osee.co.id` (voucher usage + guide), a free/mobile-light video-conference provider (design default: embedded Jitsi Meet).
- **Operations**: shifts from loopback-only local serving to persistent HTTPS hosting with public webhook endpoint and media/VC configuration.
