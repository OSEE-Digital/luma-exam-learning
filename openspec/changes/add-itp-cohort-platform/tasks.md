## 1. Schema & Foundation

- [x] 1.1 Additive migration in `server/db.js`: `users.role` (default `'murid'`), `users.teacher_id`, `users.payment_status`
- [x] 1.2 Create tables `cycles`, `enrollments`, `class_sessions`, `attendance`, `materials`, `material_progress`, `quizzes`, `quiz_attempts`, `quiz_receipts`, `assignments`, `vouchers`, `voucher_grants`, `orders`
- [x] 1.3 WIB helper for cycle date math and Day 1 (`wibDay`, `upcomingMonday`, `dayNumber`)
- [x] 1.4 Config surface: `OSEE_URL`, `OSEE_GUIDE`, `VC_DOMAIN` (CSP `frame-src`), `PAYMENT_WEBHOOK_SECRET`; `.env.example`

## 2. Identity & Roles

- [x] 2.1 `safeUser` includes `role` and `teacherId`
- [x] 2.2 Authorization middleware (`requireRole`, teacher scoping)
- [x] 2.3 Register defaults `murid`; admin endpoints create/manage users and change roles
- [x] 2.4 Role-aware landing: murid→shell, guru→Teacher dashboard, admin→Admin console
- [x] 2.5 Legacy multi-exam practice remains under explicit "Jalur"/"Latihan" entries (out of cohort flow)
- [x] 2.6 Tests: role authz (401/403), admin user CRUD, role landing

## 3. Cycle & Enrollment

- [x] 3.1 Cycle creation (Day 1 = Monday WIB) + cutoff (≤ Sunday → next Monday; after → following week)
- [x] 3.2 Enrollment with immutable `day1_date` and teacher pairing
- [x] 3.3 Admin endpoints: create cycle, assign/reassign student+teacher
- [x] 3.4 Tests: cutoff, Day 1 immutability, teacher pairing

## 4. Seven-Day Roadmap

- [x] 4.1 `GET /api/roadmap` read model (7 day types + current WIB day + assigned content + class + voucher)
- [x] 4.2 Student Roadmap page with per-day status, current-day highlight, content actions
- [x] 4.3 Gate roadmap to enrolled `murid`; guide unenrolled users
- [x] 4.4 Tests: day mapping, current-day computation, unenrolled blocked

## 5. Curriculum: Materials & ITP Quiz

- [x] 5.1 `materials` authoring (text/video/audio + ITP subject) with validation and staff CRUD
- [x] 5.2 ITP quiz authoring (A–D, section, optional `time_limit`)
- [x] 5.3 `assignments` (cycle/day/student → material or quiz) + staff endpoints
- [x] 5.4 Quiz runs on an isolated attempt store (snapshot + idempotent receipts) with server timer enforcement
- [x] 5.5 Assigned materials render on the roadmap; audio/video reuse the player; Day shows the four subject labels
- [x] 5.6 Per-question feedback/explanation after quiz finish
- [x] 5.7 Tests: server grading, idempotency, assignment visibility, completion tracking

## 6. Voucher System (osee.co.id)

- [x] 6.1 Voucher inventory + grants; two types per student (Mockup, Official)
- [x] 6.2 Status (`Aktif`/`Sudah Dipakai`/`Kadaluarsa`) and Official expiry = Day 1 + 30 days
- [x] 6.3 Student voucher page: one-click copy, osee.co.id link + guide, owner-scoped
- [x] 6.4 Admin: upload batches, assign, mark used, monitor
- [x] 6.5 Codes never in public projections beyond the owner
- [x] 6.6 Tests: expiry date, status transitions, cross-student isolation

## 7. Video Conference & Attendance

- [x] 7.1 `class_sessions` (Day 1/3/5) + "Masuk Kelas" on those days
- [x] 7.2 In-app Jitsi Meet iframe (`ClassRoom` route); CSP `frame-src`/`connect-src` for `VC_DOMAIN`
- [x] 7.3 Attendance recorded server-side on join; shown in teacher monitoring
- [x] 7.4 Staff create/schedule class sessions
- [x] 7.5 Tests: join records attendance, teacher sees attendance, CSP allows VC while keeping `script-src 'self'`

## 8. Teacher Monitoring Dashboard

- [x] 8.1 `GET /api/teacher/students` (active students scoped by `teacher_id`; admin sees all)
- [x] 8.2 Per-student per-day matrix (materials done, quiz best score, attendance, voucher status)
- [x] 8.3 Teacher dashboard UI (list + detail with authoring studio)
- [x] 8.4 Teacher isolation (403 on foreign students)
- [x] 8.5 Tests: scoping, matrix aggregation, cross-teacher denial

## 9. Registration & Payment (lynk.id)

- [x] 9.1 Pending order created on register; roadmap requires enrollment
- [x] 9.2 Signed, idempotent payment webhook (`x-webhook-secret`) + manual admin confirm
- [x] 9.3 Order states (`pending`/`paid`/`failed`/`refunded`) + admin confirm
- [x] 9.4 Tests: unpaid blocked, duplicate webhook idempotent, secret-guarded

## 10. Cross-Cutting Verification

- [x] 10.1 `openspec validate add-itp-cohort-platform --strict` and native `node --test`
- [x] 10.2 Role-flow Playwright e2e (student/admin/teacher) added; chromium env-gated (`PW_CHANNEL=bundled`) and legacy port env-gated (`E2E_LEGACY_PORT`)
- [x] 10.3 README cohort section, `.env.example`, mark WIKI as north star
- [x] 10.4 Security review: fixed a `fail()` throw bug, secret-safe webhook/VC, voucher owner-scoping
- [x] 10.5 Ops notes: env vars, `scripts/make-admin.mjs`, VC/webhook config in README

## 11. WIKI alignment (post-audit)

- [x] 11.1 Teacher can open the live class: "Sesi kelas" in the studio with "Masuk Kelas" (route `#/class/<id>`), App allows staff to open rooms
- [x] 11.2 Student personal progress summary on the roadmap (days done, materials done, quizzes taken, next class, voucher status)
- [x] 11.3 Group assigned materials & quizzes by the 4 ITP subjects on self-learning days
- [x] 11.4 Day 6 Post-Test block (assigned post-test quiz + best score, or hint)
- [x] 11.5 Profile (nickname + avatar) reachable for Guru/Admin via `#/profile-edit`
- [x] 11.6 Real lynk.id payment gateway — live verified: produk "Pendaftaran Padepokan TOEFL" (block `yjxe2j206gx4`, Rp100.000), API key + webhook (`X-Lynk-Signature`) + auto-enroll; env dikonfigurasi di `.env` (akun pilot pribadi, webhook via tunnel sementara)
