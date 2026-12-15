LUMA - SELF LEARNING

Kita akan mengembangkan platform dari repository `**luma-exam-learning**` (`https://github.com/rein3400/luma-exam-learning`) menjadi sebuah **Webapp Self-Learning TOEFL ITP** yang dilengkapi dengan kelas **Video Conference** bersama guru. Target utama aplikasi ini adalah **dipakai secara nyaman dan ringan di HP (mobile)** oleh murid dan guru.

#### **A. USER & ROLE**

* mendaftar & membayar (menggunakan PG lynk.id)
* Login ke dalam aplikasi untuk melihat **Roadmap Belajar 7 Hari** miliknya.
* Mengakses jadwal harian (1 hari = 1 sesi), membuka materi yang sudah di-assign (teks, video, audio, quiz), mengikuti kelas live via video conference bersama guru, dan mengambil/menggunakan voucher untuk Mockup serta Tes TOEFL ITP resmi di `osee.co.id`.
* Melihat progres belajar pribadi (hari yang sudah selesai, hasil quiz latihan, status voucher, dan jadwal kelas berikutnya).

**Guru (Teacher)**

* Mengelola dan mengisi materi kurikulum (teks, video, audio, dan quiz latihan sesuai format TOEFL ITP).
* Meng-assign materi ke murid atau kelas sesuai jadwal 7 hari.
* Mengajar langsung melalui fitur Video Conference pada hari-hari yang sudah dijadwalkan (Day 1, Day 3, Day 5).
* Memantau progres belajar masing-masing murid: apakah materi sudah dikerjakan, bagaimana hasil quiz hariannya, kehadiran di kelas live, serta memantau status ujian Mockup dan Post-Test murid.

**Admin**

* Mengelola akun Guru dan Murid, serta mengatur periode/cycle belajar murid (kapan seorang murid memulai Day 1).
* pendaftaran cycle nya per 7 hari starting hari senin. murid yang daftar setelah hari minggu, akan di assign untuk starting di minggu depan nya.
* Mengelola stok dan distribusi **Voucher** `**osee.co.id**` (baik voucher untuk **Mockup** maupun voucher untuk **Tes TOEFL ITP Resmi**), termasuk memantau status pemakaian dan masa berlakunya.

#### **B. URUTAN MODUL YANG HARUS DIBANGUN**

**Modul 1: Manajemen User, Role & Cycle Belajar**

* Halaman login dan profil sesuai role (Murid, Guru, Admin).
* Pengaturan **1 Cycle Murid = 7 Hari Kerja** (1 hari = 1 sesi).
* Pencatatan otomatis **tanggal hari pertama les (Day 1)** untuk setiap murid, karena tanggal ini menjadi patokan batas maksimal masa berlaku voucher ujian resmi (1 bulan).

**Modul 2: Roadmap Belajar 7 Hari (Tampilan Utama Murid)**

Tampilan visual bertahap (step-by-step) dari Day 1 sampai Day 7 agar murid tahu persis apa yang harus dilakukan setiap hari:

* **Day 1 — Mockup TOEFL ITP Resmi (Pre-Test) + Video Conference dengan Guru**
* Murid mendapatkan **Voucher Mockup** untuk mengerjakan Pre-Test resmi di `**osee.co.id**`.
* Murid mengikuti sesi **Video Conference** pertama bersama guru (perkenalan, pemetaan kemampuan awal, dan arahan belajar).
* **Day 2 — Self-Learning Materi (4 Mapel Sehari)**
* Murid belajar mandiri menyelesaikan **4 mapel/topik** dalam sehari sesuai fokus TOEFL ITP (misalnya: _Listening Comprehension_, _Structure_, _Written Expression_, dan _Reading Comprehension_).
* **Day 3 — Video Conference dengan Guru**
* Sesi kelas tatap muka online bersama guru untuk pendalaman materi dan tanya-jawab.
* Murid belajar mandiri menyelesaikan **4 mapel/topik** dalam sehari sesuai fokus TOEFL ITP (misalnya: _Listening Comprehension_, _Structure_, _Written Expression_, dan _Reading Comprehension_).
* **Day 4 — Self-Learning Materi**
* Murid melanjutkan belajar mandiri dan latihan soal berdasarkan kurikulum yang sudah di-assign oleh guru. Murid belajar mandiri menyelesaikan **4 mapel/topik** dalam sehari sesuai fokus TOEFL ITP (misalnya: _Listening Comprehension_, _Structure_, _Written Expression_, dan _Reading Comprehension_).
* **Day 5 — Video Conference dengan Guru**
* Sesi kelas tatap muka online bersama guru untuk review keseluruhan materi, pembahasan soal sulit, dan persiapan evaluasi akhir.
* Murid belajar mandiri menyelesaikan **4 mapel/topik** dalam sehari sesuai fokus TOEFL ITP (misalnya: _Listening Comprehension_, _Structure_, _Written Expression_, dan _Reading Comprehension_).
* **Day 6 — Post-Test**
* Evaluasi akhir sebelum ujian resmi untuk mengukur kesiapan dan perkembangan murid setelah mengikuti rangkaian materi dan kelas.
* belajar mandiri
* **Day 7 — Tes TOEFL ITP Resmi di** `**osee.co.id**`
* Murid mendapatkan **Voucher Tes TOEFL ITP Resmi** untuk mengikuti ujian di `**osee.co.id**`.
* Voucher ini memiliki **masa berlaku maksimal 1 bulan (30 hari) terhitung sejak hari pertama les (Day 1)**.

**Modul 3: Kurikulum, Materi Self-Learning & Quiz TOEFL ITP**

Ruang belajar mandiri yang materinya disediakan dan dapat di-assign oleh guru kepada murid dalam 4 format:

1. **Materi Teks**: Penjelasan materi, rangkuman grammar, strategi pengerjaan, dan bacaan (reading passage).
2. **Materi Video**: Video penjelasan materi dari guru/kurikulum yang ringan diputar di HP.
3. **Materi Audio**: Pemutar audio khusus latihan Listening TOEFL ITP dengan kontrol yang jelas di layar HP.
4. **Quiz / Latihan Soal (Sesuai Settings Soal TOEFL ITP)**:
* Format soal, jumlah pilihan jawaban (A–D), jenis instruksi (_Listening_, _Structure & Written Expression_, _Reading Comprehension_), dan pengaturan waktu/timer mengikuti standar soal TOEFL ITP.
* Ada umpan balik/pembahasan setelah murid selesai mengerjakan quiz latihan agar murid bisa belajar dari kesalahannya.

**Modul 4: Sistem Voucher & Akses Ujian** `**osee.co.id**`

Karena **Mockup** dan **Tes TOEFL ITP Resmi** sama-sama dilaksanakan di `**osee.co.id**` menggunakan voucher, maka aplikasi perlu memiliki modul voucher yang jelas:

* **Dua Jenis Voucher per Murid**:
1. **Voucher Mockup** (dipakai di alur awal / Day 1).
2. **Voucher Tes TOEFL ITP Resmi** (dipakai di Day 7).
* **Tampilan di Akun Murid**:
* Menampilkan kode voucher dengan tombol salin (_copy_) sekali klik.
* Menampilkan tanggal kadaluarsa otomatis (**Day 1 + 30 hari** untuk voucher resmi) beserta statusnya (_Aktif_, _Sudah Dipakai_, atau _Kadaluarsa_).
* Menyediakan tombol langsung menuju `**https://osee.co.id**` beserta panduan singkat cara memasukkan voucher di sana.
* **Manajemen di Akun Admin/Guru**:
* Fitur untuk menginput/mengunggah daftar kode voucher dari `osee.co.id` dan membagikannya ke murid sesuai jadwal cycle-nya.

**Modul 5: Video Conference (Gratis & Enteng di HP)**

* Fitur kelas online yang langsung bisa dibuka dari dalam webapp pada jadwal **Day 1, Day 3, dan Day 5** (murid tinggal klik tombol "Masuk Kelas" dari roadmap-nya).
* **Syarat utama**: Gunakan layanan atau teknologi video conference yang **gratis**, namun tetap **ringan dan lancar saat diakses lewat browser HP** (tidak bikin HP panas/lemot dan tidak wajib install aplikasi tambahan jika memungkinkan).
* Kebutuhan dasar di dalam kelas: kamera/mikrofon guru dan murid, _screen share_ agar guru bisa menampilkan materi/soal, kolom chat kelas, dan pencatatan otomatis bahwa murid sudah hadir di sesi hari tersebut.

**Modul 6: Dashboard Pantauan Guru & Progres Murid**

* Guru dapat melihat daftar murid yang sedang berjalan dalam cycle 7 hari.
* Terlihat status per hari (Day 1–Day 7): materi mana yang sudah selesai, nilai quiz latihan, kehadiran video conference, serta status klaim voucher `osee.co.id`.