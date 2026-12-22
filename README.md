# Luma — exam-learning preview

Platform belajar bertahap untuk persiapan ITP, iBT, TOEIC dan IELTS. Ini starter preview lokal, bukan kurikulum lengkap. Implementasi, ilustrasi SVG, identitas, dan konten original; terinspirasi mekanik belajar bertahap, bukan salinan kode/aset atau backend Duolingo.

## Jalankan lokal

Prasyarat: **Node.js 24+** dan npm. Rilis ini diuji dengan Node **26.12.1** pada Windows, Microsoft Edge/Chromium.

```sh
npm ci
npm run build
npm start
```

Buka **http://127.0.0.1:3344** di komputer yang menjalankan server. Buat akun sendiri lewat form; tidak ada akun/password bawaan. URL loopback ini bukan link publik dan tidak bisa dibuka dari ponsel lain. Server tetap perlu berjalan.

Jika port sudah digunakan, pilih port kosong melalui environment `PORT`. Jangan menghentikan aplikasi lain hanya untuk memakai port tersebut. Data otomatis dibuat di `data/luma.sqlite`.

## Yang berfungsi

- Registrasi, login/logout, session cookie, profil dan target harian per akun.
- Katalog sembilan profil: ITP Level 1, Level 2, Speaking digital; iBT format saat ini; TOEIC LR, Speaking, Writing; IELTS Academic dan General Training.
- Enam profil memiliki starter: **48 pelajaran dan 288 latihan original**, termasuk72 latihan Listening ITP/iBT/TOEIC/IELTS dengan audio sintetis yang bisa diputar. Cakupan aktif ditampilkan di UI; ini bukan seluruh section ujian.
- ITP Speaking, TOEIC Speaking dan TOEIC Writing masih berstatus **belum tersedia**, dengan rencana yang dapat dibaca—bukan aktivitas atau skor palsu.
- Pilihan course tersimpan per akun; progress/unlock per course terpisah. XP, hati dan streak tetap global sesuai aturan di bawah.
- Reading dapat memakai beberapa stimulus/dokumen. Short answers punya kebijakan ejaan/normalisasi dan batas kata eksplisit.
- Unit TOEIC **Operasi Pengiriman** menambah empat pelajaran: deadline, pilihan layanan, total biaya, dan perubahan tujuan pengiriman. Pilih kalimat bukti langsung di dokumen; feedback memakai kutipan sebenarnya, bukan ID internal.
- IELTS Academic menambah unit **Membaca di balik klaim**: batas bukti, fungsi paragraf, pandangan penulis, dan transfer sejarah.
- IELTS General Training menambah unit **Aturan berubah, keputusan tepat**: syarat, pembaruan terbatas, persetujuan parsial, dan respons bersyarat. Masing-masing empat pelajaran baru, bukan salinan antarjalur.
- ITP Level2 menambah **Dari rutinitas ke cerita**, dan Level1 menambah **Klausa yang saling terhubung**: delapan lesson grammar/word-bank/reading transfer yang berbeda, dengan panduan, koreksi dan penjelasan. Ini bukan replica section ujian.
- iBT menambah **Kata pulih, pesan terbaca**: empat lesson/24 latihan, termasuk sembilan pemulihan kata dengan prefix tetap dan input huruf akhir. Kunci dinilai server sebagai kata lengkap; bukan simulasi multi-gap/adaptif resmi.
- iBT **Dari suara ke makna** menambah dua lesson Listening: respons sesuai maksud dan detail percakapan. Putar/jeda/ulang audio tanpa autoplay; transkrip tersedia setelah menjawab. Audio gagal dimuat tidak diam-diam diubah menjadi soal tebak-tebakan. Suara Inggris AS sintetis, bukan rekaman resmi atau simulasi Listening lengkap.
- TOEIC LR **Dengar pesan, tentukan tindakan** menambah dua lesson/12 klip original: who/where/why, respons tidak langsung, dan pesan kerja lebih panjang tentang tindakan, perubahan, alasan, status, urutan serta tujuan. Pilihan tertulis/replay merupakan scaffold, bukan format Part2/4 lengkap.
- IELTS Academic dan General Training masing-masing mendapat dua lesson Listening baru:24 klip original dengan jawaban ketik satu kata, dari detail langsung ke koreksi/syarat. Listening resmi kedua varian sama; contoh Luma berbeda untuk latihan. Kata harus mengikuti rekaman dan batasnya, bukan essay grading atau section resmi lengkap.
- ITP Level2 menambah makna kalimat lisan dan percakapan sederhana; Level1 menambah implikasi percakapan serta tujuan/syarat talk singkat. Empat lesson/24 klip berbeda, pilihan makna, replay dan transkrip setelah jawaban; bukan section atau skor resmi.
- Halaman Latihan merekomendasikan ulasan tingkat pelajaran berdasarkan hasil sesi tuntas dan tanggal WIB. Jeda bersih1→3→7→14 hari; sesi dengan kesalahan disarankan lebih cepat. Ulasan terlalu awal tidak menaikkan tahap atau menunda deadline. Ini heuristic latihan, bukan nilai mastery/skor ujian; tidak menambah jumlah materi.
- Progress historis tanpa catatan ulasan ditandai belum dijadwalkan, bukan dianggap lemah/terlambat. GET tidak mengarang data atau menulis backfill. Ulas tetap memakai practice: tanpa XP/unlock, dengan pemulihan hati existing.
- Soal baru mengembalikan posisi baca dan fokus keyboard ke pertanyaan. Retry jawaban tetap menggunakan receipt yang sama.
- Attempt baru menyimpan snapshot lesson server-side agar revisi katalog tidak mengubah sesi yang sedang berjalan.
- Arsip prototipe A1 tetap tersedia secara terpisah: 12 pelajaran/72 soal lama, bukan dihitung sebagai tambahan materi ujian.
- Learning path terkunci berurutan; penilaian dan pembukaan pelajaran dilakukan server.
- Jawaban salah mengurangi satu hati lalu dijadwalkan ulang; refresh melanjutkan posisi yang tersimpan.
- Lima hati awal. Latihan pemulih tidak mengurangi hati dan menambah satu setelah selesai, maksimal lima. Latihan pemulih tidak membuka pelajaran atau memberikan XP.
- Penyelesaian pertama memberi 20 XP. Review pada hari berikutnya memberi 5 XP; maksimal satu award per pelajaran/hari. Retry identik tidak menggandakan penalti maupun reward.
- Streak dan hari belajar memakai **WIB / Asia/Jakarta**. Belajar, review, atau praktik yang selesai menghitung hari aktif. Target harian 10, 20, atau 30 XP.
- Progress dan akun tetap tersimpan setelah logout/login maupun server/database dibuka ulang.
- UI responsif, keyboard focus, feedback, loading dan retry saat koneksi gagal.

## Development

Setelah langkah instalasi dan build di atas:

```sh
npm run dev
```

Vite berjalan di `http://127.0.0.1:5173`, API di port 3344. Hentikan `npm start` milik proyek ini sebelum menjalankan mode dev agar tidak bentrok. Proxy Vite mengirim `/api` ke Express. Setelah mengubah source dan ingin menjalankan versi produksi lokal lagi, ulangi `npm run build` lalu `npm start`.

## Verifikasi

```sh
npm run validate:content
npm test
npm run build
npm run test:e2e
# atau semua gate:
npm run check
```

- Unit/integration memakai `node:test`, Supertest, dan SQLite sungguhan. Termasuk isolasi dua akun, token logout yang tidak dapat dipakai kembali, stale step, replay ID dengan payload berubah, penilaian, batas WIB dan reopen database dengan cookie yang sama.
- Browser suite memakai Microsoft Edge headless dan sebelas server fixture terpisah: legacy di port4321, exam di4322, evidence di4323, IELTS di4324, ITP di4325, word recovery di4326, review di4327, Listening iBT di4328, Listening TOEIC di4329, IELTS typed Listening di4330, dan ITP Listening di4331 (`reuseExistingServer: false`). Kesebelasnya memakai guard autentikasi/rate-limit aplikasi yang sama. Tidak memakai database akun lokal. Jika Edge tidak tersedia, install Playwright Chromium dan ubah `channel: 'msedge'` di `playwright.config.js` menjadi `channel: 'chromium'`; perubahan browser tersebut harus diuji ulang.
- Sebagian skenario memakai akun sintetis yang dibuat melalui API normal untuk setup. Test login/registrasi/logout memakai form sungguhan. Uji gangguan jaringan secara sengaja memutus request/acknowledgement; bukan API sukses palsu.
- Screenshots: `qa/v2/screenshots/`, `qa/v2/legacy-screenshots/`, `qa/v3/screenshots/`, `qa/v4/screenshots/`, `qa/v5/screenshots/`, `qa/v6/screenshots/`, `qa/v7/screenshots/`, `qa/v8/screenshots/`, `qa/v9/screenshots/`, `qa/v10/screenshots/`, dan `qa/v11/screenshots/`; laporan browser default: `qa/e2e-results.json`. `E2E_STATIC_DIR`, `E2E_REPORT`, dan `E2E_SHOTS` dapat mengisolasi bundle/laporan QA. Trace, video, dan penyimpanan cookie ke disk tidak diaktifkan.
- Paket source tidak menyertakan akun, database, `.env`, `node_modules`, atau build/cache lokal. Jalankan instalasi/build dari source bersih sebelum menggunakannya.

## Struktur

- `content/exams/catalog.json`: metadata sembilan profil dan rencana materi.
- `content/exams/packs/`: paket starter original, versioned IDs, keys, rationale dan stimulus refs. Jangan menaruh file ini di `public/`.
- `server/catalog.js`, `server/content-validation.js`: registry, public projection dan fail-closed pack validation.
- `scripts/validate-content.mjs`: pemeriksa schema/referensi, key lewat grader nyata, dedup kontekstual, dan hitungan konten. Ini bukan review pedagogis independen.
- `content/audio/manifest.json`, WAV digest-addressed dan `server/audio.js`: original synthetic clips, private scripts, bounded PCM/hash checks dan referensi snapshot. Jangan memindahkannya ke `public/`; jangan menghapus digest lama yang masih dirujuk attempt.
- `docs/plans/listening-phase-7.md`, `docs/curriculum/FIRST-LISTENING-UNIT.md`: progression, player, media ownership, actual1.6 upgrade dan batas kualitas suara.
- `docs/plans/toeic-listening-phase-8.md`, `docs/curriculum/TOEIC-LISTENING-UNIT.md`: progression TOEIC Listening, sumber task-family, batas scaffold dan immutable-media upgrade.
- `tests/helpers/v17-runtime.js`: rekonstruksi actual1.7 dari source/JSON beku dan WAV immutable bersama yang harus cocok dengan hash predecessor sebelum disalin ke fixture.
- `docs/plans/ielts-typed-listening-phase-9.md`, `docs/curriculum/IELTS-LISTENING-UNITS.md`: shared IELTS Listening skills,24 typed answers, original media and explicit one-word scaffold limits.
- `tests/helpers/v18-runtime.js`, `tests/ielts-listening-upgrade.test.js`: actual1.8 source/JSON plus hash-verified shared24 WAVs; both IELTS histories and an older TOEIC audio receipt survive current-runtime reopen.
- `tests/audio-text-api.test.js`: real typed grading, snapshot policy/media, first/final media failure atomicity and exact committed receipt replay.
- `docs/plans/itp-listening-phase-10.md`, `docs/curriculum/ITP-LISTENING-UNITS.md`: distinct ITP sentence-meaning, conversation implication and short-talk progression, original media and explicit learning-scaffold limits.
- `tests/helpers/v19-runtime.js`, `tests/itp-listening-upgrade.test.js`: actual1.9 source/JSON with48 immutable shared WAVs, meaningful old ITP progress/active Reading and both new units through real APIs.
- `server/content.js`: arsip A1 v1 dengan ID tetap untuk mempertahankan progress lama.
- `server/grading.js`: normalisasi/penilaian dan whitelist soal publik.
- `server/auth.js`, `server/db.js`, `server/app.js`: password scrypt, hashed sessions, validasi, HTTP API.
- `server/learning.js`: attempt, receipt idempotency, transaksi progress/XP/hati/streak.
- `src/`: React UI dan stylesheet. Font Nunito di-host sendiri, bukan request Google Fonts saat menggunakan app.
- `tests/`: regression tests dan alur browser.
- `docs/PRD.md`: kontrak historis prototipe v1.
- `docs/curriculum/SCOPE-DECISIONS.md`: scope varian yang dikonfirmasi.
- `docs/plans/exam-courses-phase-1.md`: kontrak fondasi multi-course.
- `docs/plans/evidence-reading-phase-2.md`: kontrak unit Reading dan interaksi bukti.
- `docs/curriculum/SHIPPING-UNIT.md`: isi, progression, dan batas pemeriksaan materi unit TOEIC.
- `docs/plans/ielts-reading-phase-3.md`, `docs/curriculum/IELTS-READING-UNITS.md`: kontrak dan progression dua unit IELTS; paragraph blocks tidak dihitung sebagai passage panjang terpisah.
- `docs/plans/itp-language-phase-4.md`, `docs/curriculum/ITP-LANGUAGE-UNITS.md`: progression ITP, instruksi susun kata yang dibatasi secara eksplisit, dan batas review internal.
- `docs/plans/ibt-word-recovery-phase-5.md`, `docs/curriculum/IBT-WORD-RECOVERY-UNIT.md`: kontrak interaksi word dan progression unit iBT.
- `tests/ibt-upgrade.test.js`, `tests/word-api.test.js`: actual archived v1.4 runtime → current runtime dengan progress/attempt aktif, serta cue/key snapshot, ownership, replay dan reopen. Frozen runtime juga dipakai pada dua upgrade fixture terdahulu agar tidak menyamakan backend current dengan predecessor.
- `docs/plans/spaced-review-phase-6.md`, `docs/curriculum/SPACED-REVIEW.md`: policy, batas klaim dan kontrak review. `server/review.js` menyediakan jadwal/proyeksi owned; hook completion memakai transaksi existing.
- `tests/review-upgrade.test.js`: actual archived1.5 runtime/content → current runtime, tanpa mengarang ulasan historis. Fixture browser4327 memakai clock file khusus test dan guard normal; production entrypoint tidak memiliki pengatur waktu.
- `tests/itp-upgrade.test.js`: progres ITP dari pack v1.3, termasuk susun kata dan attempt aktif, dilanjutkan lewat API/database aktual setelah ekspansi.
- `tests/ielts-upgrade.test.js`: progres IELTS berisi data dan attempt aktif dari pack terpublikasi tetap dapat dilanjutkan setelah ekspansi/reopen; bukan hanya smoke database kosong.

## Data dan operasional

Environment opsional (dibaca proses Node, bukan otomatis dari file `.env`):

- `PORT`: default `3344`.
- `HOST`: default `127.0.0.1` (loopback saja).
- `DB_PATH`: default `data/luma.sqlite`; gunakan disk persisten.
- `STATIC_DIR`: default `dist`; dipakai untuk memverifikasi candidate build tanpa mengganti bundle yang sedang dilayani.
- `APP_ORIGIN`: origin yang diizinkan (boleh lebih dari satu, dipisah koma); bila semuanya HTTPS, cookie memakai `Secure` dan HSTS diaktifkan.

Password tidak disimpan plaintext. Session berlaku tujuh hari, disimpan sebagai hash token. Request mutasi memerlukan JSON dan origin yang sesuai; batas body 12 KB. Auth dibatasi 30 request/15 menit/IP; seluruh API 300 request/menit/IP. Batas ini memakai memory proses, bukan penyimpanan rate-limit terdistribusi. HTML memakai CSP/Helmet dan API `Cache-Control: no-store`.

Untuk backup, hentikan server dengan normal, lalu salin database beserta file SQLite `-wal`/`-shm` jika masih ada. Jangan menghapus `data/` untuk memperbaiki tes; tes memakai `tests/.tmp/` sendiri. Tidak ada endpoint publik untuk reset akun/data.

## Cohort ITP 7 hari (Task 1)

Selain jalur latihan mandiri, aplikasi kini punya alur cohort TOEFL ITP (mengacu `docs/WIKI.md`):

- **Peran**: `murid`, `guru`, `admin`. Registrasi default `murid`. Bootstrap admin pertama: daftar akun di aplikasi, lalu `node scripts/make-admin.mjs email@contoh.test`.
- **Cycle 7 hari**: Day 1 = Senin (WIB); konfirmasi pembayaran ≤ Minggu → Senin berikutnya, setelah Minggu → minggu depannya. Day 1 dicatat otomatis dan tidak berubah.
- **Roadmap murid**: Day 1–7 dengan materi & quiz yang di-assign guru, tombol Masuk Kelas (Day 1/3/5), dan voucher.
- **Materi & quiz**: guru membuat materi (teks/video/audio) dan quiz A–D dengan timer + pembahasan, lalu assign ke cycle/hari. Quiz dinilai di server.
- **Voucher osee.co.id**: admin mengunggah kode dan meng-assign ke murid; voucher resmi kedaluwarsa Day 1 + 30 hari; status Aktif/Sudah Dipakai/Kadaluarsa; salin 1 klik + tautan + panduan.
- **Video conference**: embed Jitsi Meet di dalam webapp (Day 1/3/5); kehadiran dicatat saat murid bergabung.
- **Pantauan guru**: daftar murid cycle aktif + matriks per hari (materi selesai, skor quiz, kehadiran, status voucher).
- **Kelas & progres**: guru membuka kelas via **Kelola Materi → Sesi kelas → Masuk Kelas**; murid melihat ringkasan progres (hari/materi/quiz, kelas berikutnya, status voucher) di atas Roadmap, materi/quiz dikelompokkan per 4 mapel, dan Day 6 punya blok **Post-Test**.
- **Pembayaran**: order dibuat saat registrasi; admin bisa konfirmasi manual, atau provider memanggil `/api/payments/webhook` (header `x-webhook-secret`, env `PAYMENT_WEBHOOK_SECRET`).

Env opsional: `OSEE_URL`, `OSEE_GUIDE`, `VC_DOMAIN` (default `meet.jit.si`), `PAYMENT_WEBHOOK_SECRET`. Salin `.env.example` → `.env` (jangan commit; `.env` di-gitignore). `npm run dev` memuat `.env` otomatis dan memakai Vite di **5174** (`APP_ORIGIN` harus sama, sudah diset di `.env`); `npm start` tidak memuat `.env`. Spesifikasi Task 2 (bank soal + rotasi mingguan) dan Task 3 (profil/avatar, quiz gaya Quizizz, live chat AnyChat) ada di `openspec/changes/`.

### OSEE daily learning, Kurikulum 4 & feedback

- **Daily Learning Progress** (`GET /api/daily-progress`): target wajib 4 kurikulum × 45 menit = **180 menit/hari**; game Roblox +30 menit bersifat opsional dan tidak menghambat target. Progres dihitung dari penyelesaian aktivitas belajar dan waktu belajar aktif (heartbeat `POST /api/study-time` setiap 15 detik saat halaman belajar aktif).
- **Sequential curriculum**: Curriculum 1 (Listening) → 2 (Structure) → 3 (Written) → 4 (Personalized). Node yang belum gilirannya berstatus `locked` di API dan UI; status `in_progress`/`completed` tersimpan di `blueprint_node_progress` dan bertahan setelah logout/login.
- **Turtle motivation & teacher feedback** (`/api/feedback/me`, `/api/feedback/:userId`): guru/admin mengisi motivasi, apresiasi, catatan, evaluasi, rekomendasi per murid; murid hanya melihat miliknya. Tersedia di Padepokan, dashboard murid, Pantauan Guru, dan tab Feedback Admin.
- **Kurikulum 4 · Personalized** (`/api/personalized`, `/api/personalized/me`): guru memilih murid, drag-and-drop soal dari Bank Soal, mengatur urutan, menghapus, lalu murid mengerjakannya lewat sesi kuis personalized. Soal tampil di node Kurikulum 4 Padepokan dan panel dashboard murid.
- **Media aman** (`/api/media/upload`, `/api/media/:id/stream`): video/audio di-upload ke `data/media` (privat), di-stream dengan dukungan Range dan `Content-Disposition: inline`, tanpa tombol unduh (`controlsList="nodownload"`); YouTube/Vimeo dirender sebagai embed di dalam aplikasi.
- **Bulk import materi** (`/api/materials/bulk`): CSV/XLSX (semua worksheet dibaca) dengan validasi baris, deteksi duplikat (judul+tipe+mapel), dan laporan berhasil/gagal.
- **Cycle management guru/admin** (`/api/cycles`, `/api/cycles/:id/enroll`, `/api/cycles/:id/students`): membuat cycle dengan nama/periode, memilih murid, enroll, assign materi/quiz per kurikulum, dan melihat progres. Admin tetap memakai alur Senin untuk pembuatan cycle otomatis.
- **Quiz dari node belajar**: tautan node kini membawa subject + hari (`#/quiz-session/<subject>/<hari>`) dan langsung memulai sesi dengan soal bank yang sesuai; menyelesaikan kuis menandai progres kurikulum terkait.

### Task 2 & 3 — fondasi yang sudah ada

- **Bank soal + rotasi** (`#/bank`): `GET /api/bank/slice` mengembalikan soal per mapel untuk rotasi mingguan (batas **Minggu 00:00 WIB**). Admin mengimpor soal lewat `POST /api/admin/bank/import`; tab **Bank** di konsol admin juga menampilkan **daftar soal** (prompt/opsi/kunci) + tombol hapus. Seed asli masih menunggu 3 dokumen kurikulum.
- **Quiz sesi gaya Quizizz** (`#/quiz-session`): 10–20 soal dari bank, dinilai server + pembahasan per soal.
- **Profil/avatar** (`#/profile-edit`): nama panggilan + 6 avatar placeholder; aset avatar final menyusul.
- **Live chat bantuan** (widget pojok kanan bawah): pesan ke **Guru** masuk ke inbox guru yang ditugaskan (`enrollments.teacher_id`) dan bisa dibalas dari tab **Bantuan** di dashboard guru; pesan ke **Admin** masuk inbox **Bantuan** admin (global) dan diteruskan ke WhatsApp admin via AnyChat (`POST /public/v1/chat/{id}/message`, header `x-api-key`, body `agent`) bila `ANYCHAT_API_KEY` + `ANYCHAT_ADMIN_CHAT_ID` + `ANYCHAT_AGENT_ID` diset; balasan dari WhatsApp ditarik otomatis ke widget. Retensi pesan bisa dimatikan dengan `SUPPORT_RETENTION=off`.

E2E role-flow (macOS, bundled Chromium): `PW_CHANNEL=bundled E2E_LEGACY_PORT=4341 npx playwright test --project=cohort`.

### Padepokan TOEFL blueprint (alignment)

Layer tambahan di atas flow cohort WIKI (tanpa mengubah Task 1–3):

- **Hari 0–7**: Hari 0 Pre-Test (sinkron skor + topik lemah dari Sistem Mock-up), Hari 1 Live Briefing + Rapor Diagnostik + auto-unlock Additional Materials, Hari 2–6 **5 node/hari** (Listening/Structure/Written 45m + Additional + Roblox Redeem Code), Hari 7 Post-Test + grafik perbandingan + Auto-Certificate.
- **Drip content** per-cycle (`completion` default / `time` 00:00 WIB), **Roblox Redeem Code**, **live check-up Hari 3 & 6** (Jitsi default / Zoom adapter), dan monitoring guru blueprint.
- Aktifkan per cycle: `PATCH /api/admin/cycles/:id/blueprint { enabled, drip_policy, live_provider }`.
- Detail kontrak/endpoint/env/rollback: `docs/padepokan-blueprint.md`.
- Halaman murid: `#/padepokan`.

### Pembayaran Lynk.id

Integrasi Open API Lynk.id untuk pendaftaran (checkout link + webhook `payment.received`/`payment.expired` dengan verifikasi `X-Lynk-Signature`, auto-enroll ke cycle Senin berikutnya). Halaman murid `#/payment`. Env: `LYNK_API_KEY`, `LYNK_BLOCK_ID`, `LYNK_MERCHANT_KEY`, `LYNK_BASE_URL`, `LYNK_AUTO_ENROLL`, `LYNK_DEFAULT_TEACHER_ID`. Detail: `docs/lynk-payment.md`.

## Batas rilis

Ini **starter preview lokal multiuser**, belum public production deployment. Kurikulum panjang lengkap, Listening bagian penuh/lintas aksen, recording/speaking dan feedback writing berbasis rubric belum tersedia. Listening awal ITP/iBT/TOEIC/IELTS memakai72 klip sintetis, belum mendapat review akustik manusia/independen. Tidak ada prediksi band atau skor resmi. Materi telah diperiksa secara internal, belum mendapat review pedagogis independen.

Migrasi menambah pilihan course tanpa menghapus data; akun lama tetap masuk ke prototipe A1. Akun baru memilih jalur. Snapshot attempt baru melindungi sesi dari perubahan isi; ID legacy dipertahankan sebagai jalur kompatibilitas.

Belum ada email verification, reset password, offline sync, leaderboard, AI tutor, integrasi pembayaran otomatis lynk.id (baru kerangka order + webhook/manual), integrasi AnyChat nyata (adapter API sudah ada; tinggal `ANYCHAT_API_KEY` + `ANYCHAT_CHAT_ID` + `ANYCHAT_AGENT_ID` dan channel WhatsApp aktif), seed bank soal asli (3 dokumen kurikulum), maupun aset avatar final — fondasi Task 2/3 (bank rotasi, quiz sesi, avatar placeholder, live chat) sudah tersedia. Email adalah identifier akun dan belum dibuktikan kepemilikannya; jangan pakai password yang sama dengan layanan lain. Browser di perangkat fisik, Safari/Firefox, deployment HTTPS, backup restore operasional, dan beban multi-instance belum diverifikasi.

Sebelum publikasi internet perlu scope terpisah untuk hosting persisten, HTTPS, pengaturan trusted proxy/rate limit, backup, pengelolaan akun dan privasi. Jangan deploy SQLite ini ke filesystem serverless yang sementara.

Font Nunito menggunakan SIL Open Font License; salinan di `public/licenses/Nunito-OFL.txt`. Dependency lain mengikuti license masing-masing. Source proyek ini tidak diberi license open-source melalui rilis ini.
