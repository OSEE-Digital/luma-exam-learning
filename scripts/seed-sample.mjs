import { openDatabase } from "../server/db.js";
import { newId } from "../server/auth.js";

const db = openDatabase(process.env.DB_PATH || "data/luma.sqlite");
const now = () => Date.now();
const DAY = 86400000;

const enrollment = db
  .prepare(
    "SELECT * FROM enrollments WHERE status='active' ORDER BY created_at LIMIT 1",
  )
  .get();
if (!enrollment) {
  console.error(
    "Tidak ada enrollment aktif. Daftarkan dulu murid ke cycle dari Konsol Admin → Cycle.",
  );
  process.exit(1);
}
const cycleId = enrollment.cycle_id;
const userId = enrollment.user_id;
const day1ms = Date.parse(enrollment.day1_date + "T00:00:00.000Z");
const student = db.prepare("SELECT name FROM users WHERE id=?").get(userId);

function material({ type, title, section, body, url }) {
  const ex = db
    .prepare("SELECT id FROM materials WHERE title=? AND section=?")
    .get(title, section);
  if (ex) return ex.id;
  const id = newId();
  db.prepare(
    "INSERT INTO materials(id,type,title,section,body,url,created_by,created_at) VALUES(?,?,?,?,?,?,NULL,?)",
  ).run(id, type, title, section, body ?? null, url ?? null, now());
  return id;
}
function quiz({ title, section, timeLimit, questions }) {
  const ex = db.prepare("SELECT id FROM quizzes WHERE title=?").get(title);
  if (ex) return ex.id;
  const id = newId();
  db.prepare(
    "INSERT INTO quizzes(id,title,section,time_limit,questions,created_by,created_at) VALUES(?,?,?,?,?,NULL,?)",
  ).run(
    id,
    title,
    section,
    timeLimit ?? null,
    JSON.stringify(questions),
    now(),
  );
  return id;
}
function assign(day, kind, refId) {
  const ex = db
    .prepare(
      "SELECT 1 FROM assignments WHERE cycle_id=? AND day=? AND kind=? AND ref_id=? AND user_id IS NULL",
    )
    .get(cycleId, day, kind, refId);
  if (ex) return;
  db.prepare(
    "INSERT INTO assignments(id,cycle_id,day,kind,ref_id,user_id,created_by,created_at) VALUES(?,?,?,?,?,NULL,NULL,?)",
  ).run(newId(), cycleId, day, kind, refId, now());
}
function session(day) {
  const ex = db
    .prepare("SELECT 1 FROM class_sessions WHERE cycle_id=? AND day=?")
    .get(cycleId, day);
  if (ex) return;
  const domain = process.env.VC_DOMAIN || "meet.jit.si";
  const room = `https://${domain}/luma-${cycleId.slice(0, 8)}-d${day}`;
  db.prepare(
    "INSERT INTO class_sessions(id,cycle_id,day,room_url,scheduled_at,started_at,created_at) VALUES(?,?,?,?,?,NULL,?)",
  ).run(
    newId(),
    cycleId,
    day,
    room,
    day1ms + (day - 1) * DAY + 9 * 3600000,
    now(),
  );
}
function voucher(code, type) {
  const ex = db.prepare("SELECT id FROM vouchers WHERE code=?").get(code);
  if (ex) return ex.id;
  const id = newId();
  db.prepare(
    "INSERT INTO vouchers(id,code,type,status,expires_at,created_at) VALUES(?,?,?,'unused',NULL,?)",
  ).run(id, code, type, now());
  return id;
}
function grant(voucherId, type) {
  const existing = db
    .prepare("SELECT 1 FROM voucher_grants WHERE enrollment_id=? AND type=?")
    .get(enrollment.id, type);
  if (existing) return;
  const v = db.prepare("SELECT * FROM vouchers WHERE id=?").get(voucherId);
  if (!v || v.status !== "unused") return;
  db.prepare("UPDATE vouchers SET status='assigned' WHERE id=?").run(voucherId);
  db.prepare(
    "INSERT INTO voucher_grants(id,enrollment_id,voucher_id,type,created_at,used_at) VALUES(?,?,?,?,?,NULL)",
  ).run(newId(), enrollment.id, voucherId, type, now());
}

const SAMPLE_AUDIO = "https://www.w3schools.com/html/horse.mp3";
const SAMPLE_VIDEO = "https://www.w3schools.com/html/mov_bbb.mp4";

const mReading = material({
  type: "text",
  title: "Reading · Main Idea & Detail",
  section: "reading",
  body: "1. Baca kalimat pertama tiap paragraf untuk menangkap gagasan utama.\n2. Tandai kata kunci (however, therefore, for example) sebagai penanda struktur.\n3. Untuk soal detail, cari parafrase—bukan kata yang sama persis.\n\nLatihan: tentukan topik, gagasan utama, lalu detail pendukung pada bacaan pendek.",
});
const mStructure = material({
  type: "text",
  title: "Structure · Subject–Verb Agreement",
  section: "structure",
  body: "Subjek tunggal → kata kerja tunggal (he goes). Subjek jamak → kata kerja jamak (they go).\nPerhatikan frasa penyela: 'The box of books IS heavy'. Fokus pada subjek inti, bukan objek preposisi.",
});
const mWritten = material({
  type: "text",
  title: "Written Expression · Common Errors",
  section: "written",
  body: "Kesalahan umum: paralelisme (reading, writing, and to listen), pronoun reference, dan word form (success vs successful). Pilih bentuk yang sejajar dan sesuai konteks.",
});
const mListeningAudio = material({
  type: "audio",
  title: "Listening · Short Conversation",
  section: "listening",
  body: null,
  url: SAMPLE_AUDIO,
});
const mReadingVideo = material({
  type: "video",
  title: "Reading · Strategy Video",
  section: "reading",
  body: null,
  url: SAMPLE_VIDEO,
});

const qListening = quiz({
  title: "Latihan Listening 1",
  section: "listening",
  timeLimit: 180,
  questions: [
    {
      prompt: 'You hear: "I couldn\'t agree more." What does the speaker mean?',
      options: ["Strongly agrees", "Disagrees", "Is unsure", "Is angry"],
      accepted: ["Strongly agrees"],
      explanation: "Ungkapan persetujuan kuat.",
    },
    {
      prompt: 'You hear: "The meeting has been put off." What happened?',
      options: ["Postponed", "Canceled", "Started", "Moved"],
      accepted: ["Postponed"],
      explanation: "'Put off' = ditunda.",
    },
    {
      prompt: 'You hear: "Could you speak up?" What does the speaker want?',
      options: ["A louder voice", "A slower pace", "A copy", "A break"],
      accepted: ["A louder voice"],
      explanation: "'Speak up' = lebih keras.",
    },
  ],
});
const qStructure = quiz({
  title: "Latihan Structure 1",
  section: "structure",
  timeLimit: 240,
  questions: [
    {
      prompt: "She ___ to school by bus every day.",
      options: ["goes", "go", "going", "gone"],
      accepted: ["goes"],
      explanation: "Subjek tunggal → goes.",
    },
    {
      prompt: "If I ___ more time, I would travel.",
      options: ["had", "have", "has", "having"],
      accepted: ["had"],
      explanation: "Conditional type 2.",
    },
    {
      prompt: "The report ___ by the manager last week.",
      options: ["was written", "wrote", "is writing", "writes"],
      accepted: ["was written"],
      explanation: "Passive past.",
    },
  ],
});
const qWritten = quiz({
  title: "Latihan Written Expression 1",
  section: "written",
  questions: [
    {
      prompt: "Choose the grammatically correct sentence.",
      options: [
        "He doesn't like coffee.",
        "He don't like coffee.",
        "He not like coffee.",
        "He doesn't likes coffee.",
      ],
      accepted: ["He doesn't like coffee."],
      explanation: "He + doesn't + base verb.",
    },
    {
      prompt: "Choose the correctly written sentence.",
      options: [
        "They're going to the library.",
        "Their going to the library.",
        "There going to the library.",
        "Theyre going to the library.",
      ],
      accepted: ["They're going to the library."],
      explanation: "They're = they are.",
    },
  ],
});
const qReading = quiz({
  title: "Latihan Reading 1",
  section: "reading",
  timeLimit: 300,
  questions: [
    {
      prompt: 'The word "abundant" is closest in meaning to:',
      options: ["plentiful", "scarce", "hidden", "tiny"],
      accepted: ["plentiful"],
      explanation: "Abundant = berlimpah.",
    },
    {
      prompt: 'The word "rapid" most nearly means:',
      options: ["fast", "slow", "quiet", "heavy"],
      accepted: ["fast"],
      explanation: "Rapid = cepat.",
    },
    {
      prompt: 'The word "decline" most nearly means:',
      options: ["decrease", "increase", "remain", "expand"],
      accepted: ["decrease"],
      explanation: "Decline = menurun.",
    },
  ],
});
const qPostTest = quiz({
  title: "Post-Test TOEFL ITP",
  section: "reading",
  timeLimit: 300,
  questions: [
    {
      prompt: "She ___ to school by bus every day.",
      options: ["goes", "go", "going", "done"],
      accepted: ["goes"],
      explanation: "Subject tunggal.",
    },
    {
      prompt: 'The word "abundant" is closest in meaning to:',
      options: ["plentiful", "scarce", "hidden", "tiny"],
      accepted: ["plentiful"],
      explanation: "Abundant = berlimpah.",
    },
    {
      prompt: "Choose the correct sentence.",
      options: [
        "Each of the students has a book.",
        "Each of the students have a book.",
        "Each of the student have a book.",
        "Each of the students having a book.",
      ],
      accepted: ["Each of the students has a book."],
      explanation: "Each = singular.",
    },
  ],
});

// Day 2 — 4 mapel (materi + quiz)
assign(2, "material", mReading);
assign(2, "material", mStructure);
assign(2, "material", mWritten);
assign(2, "material", mListeningAudio);
assign(2, "quiz", qReading);
assign(2, "quiz", qStructure);
assign(2, "quiz", qWritten);
assign(2, "quiz", qListening);
// Day 3/4/5 — variasi
assign(3, "material", mReadingVideo);
assign(3, "quiz", qReading);
assign(4, "material", mStructure);
assign(4, "quiz", qStructure);
assign(5, "material", mWritten);
assign(5, "quiz", qWritten);
// Day 6 — Post-Test
assign(6, "quiz", qPostTest);

// Kelas live Day 1/3/5
[1, 3, 5].forEach(session);

// Voucher Mockup + Resmi
grant(voucher("SAMPLE-MOCKUP-001", "mockup"), "mockup");
grant(voucher("SAMPLE-OFFICIAL-001", "official"), "official");

// Konfirmasi pembayaran murid (opsional)
db.prepare(
  "UPDATE orders SET status='paid', paid_at=? WHERE user_id=? AND status='pending'",
).run(now(), userId);
db.prepare("UPDATE users SET payment_status='paid' WHERE id=?").run(userId);

const counts = {
  materials: db.prepare("SELECT COUNT(*) n FROM materials").get().n,
  quizzes: db.prepare("SELECT COUNT(*) n FROM quizzes").get().n,
  assignments: db.prepare("SELECT COUNT(*) n FROM assignments").get().n,
  class_sessions: db.prepare("SELECT COUNT(*) n FROM class_sessions").get().n,
  voucher_grants: db.prepare("SELECT COUNT(*) n FROM voucher_grants").get().n,
};
console.log(
  `Seed selesai untuk murid "${student?.name}" (cycle ${enrollment.day1_date}).`,
);
console.log(JSON.stringify(counts));
db.close();
