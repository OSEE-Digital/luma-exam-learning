import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";
import { parseXlsx } from "../server/tabular.js";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.MEDIA_DIR = mkdtempSync(path.join(tmpdir(), "osee-media-"));

const NOW = Date.parse("2026-12-09T03:00:00.000Z");
const DAY1 = "2026-12-07";

async function register(app, name) {
  const agent = request.agent(app);
  const r = await agent.post("/api/auth/register").send({
    name,
    email: `${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
  });
  assert.equal(r.status, 201);
  return { agent, user: r.body.user };
}

async function setup({ nowMs = NOW } = {}) {
  let clock = nowMs;
  const c = createApp({ dbPath: ":memory:", now: () => clock });
  const admin = await register(c.app, "Admin");
  c.db.prepare("UPDATE users SET role='admin' WHERE id=?").run(admin.user.id);
  const guru = await admin.agent.post("/api/admin/users").send({
    name: "Guru Satu",
    email: `guru-${randomUUID()}@example.test`,
    password: "Synthetic-passphrase!",
    dailyGoal: 20,
    role: "guru",
  });
  assert.equal(guru.status, 201);
  const student = await register(c.app, "Murid Satu");
  const cycle = await admin.agent
    .post("/api/admin/cycles")
    .send({ day1Date: DAY1, name: "Cycle Test" });
  assert.equal(cycle.status, 201);
  const cycleId = cycle.body.cycle.id;
  const enroll = await admin.agent.post("/api/admin/enrollments").send({
    userId: student.user.id,
    teacherId: guru.body.user.id,
    cycleId,
  });
  assert.equal(enroll.status, 201);
  const enabled = await admin.agent
    .patch(`/api/admin/cycles/${cycleId}/blueprint`)
    .send({ enabled: true });
  assert.equal(enabled.status, 200);
  c.db
    .prepare(
      "INSERT INTO diagnostic_results(id,user_id,cycle_id,assessment_type,attempt_ref,created_at) VALUES(?,?,?,?,?,?)",
    )
    .run(
      randomUUID(),
      student.user.id,
      cycleId,
      "pre_test",
      "pre-1",
      nowMs,
    );
  const loginGuru = request.agent(c.app);
  const guruLogin = await loginGuru
    .post("/api/auth/login")
    .send({ email: guru.body.user.email, password: "Synthetic-passphrase!" });
  assert.equal(guruLogin.status, 200);
  return {
    c,
    admin,
    guru: { agent: loginGuru, user: guru.body.user },
    student,
    cycleId,
    setNow: (ms) => {
      clock = ms;
    },
  };
}

function seedQuestions(db, count = 3) {
  const insert = db.prepare(
    "INSERT INTO question_bank(id,subject,payload,created_at) VALUES(?,?,?,?)",
  );
  const ids = [];
  for (let i = 0; i < count; i += 1) {
    const id = `q-${i + 1}-${randomUUID()}`;
    insert.run(
      id,
      "listening",
      JSON.stringify({
        kind: "choice",
        prompt: `Question ${i + 1}?`,
        options: ["A", "B", "C", "D"],
        accepted: ["A"],
        explanation: "Because A.",
      }),
      NOW,
    );
    ids.push(id);
  }
  return ids;
}

test("sequential curriculum locks 2-4, unlocks in order, and daily progress persists at 180 minutes", async () => {
  const { c, student } = await setup();
  try {
    const initial = await student.agent.get("/api/blueprint/days/2/nodes");
    assert.equal(initial.status, 200);
    const byKey = Object.fromEntries(
      initial.body.nodes.map((node) => [node.key, node]),
    );
    assert.equal(byKey.listening.status, "in_progress");
    assert.equal(byKey.structure.status, "locked");
    assert.equal(byKey.written.status, "locked");
    assert.equal(byKey.additional.status, "locked");
    assert.equal(byKey.additional.curriculum, 4);
    assert.equal(byKey.roblox.optional, true);

    const blocked = await student.agent
      .post("/api/blueprint/nodes/2/structure/complete")
      .send({});
    assert.equal(blocked.status, 403);
    assert.equal(blocked.body.code, "NODE_LOCKED");

    const lockedQuiz = await student.agent
      .post("/api/quiz-sessions")
      .send({ subject: "structure", day: 2 });
    assert.equal(lockedQuiz.status, 403);
    assert.equal(lockedQuiz.body.code, "NODE_LOCKED");

    const lockedDayQuiz = await student.agent
      .post("/api/quiz-sessions")
      .send({ subject: "listening", day: 3 });
    assert.equal(lockedDayQuiz.status, 403);
    assert.equal(lockedDayQuiz.body.code, "LOCKED");

    const lockedTime = await student.agent
      .post("/api/study-time")
      .send({ day: 2, node: "structure", seconds: 15 });
    assert.equal(lockedTime.status, 403);
    assert.equal(lockedTime.body.code, "NODE_LOCKED");
    const lockedDayTime = await student.agent
      .post("/api/study-time")
      .send({ day: 3, node: "listening", seconds: 15 });
    assert.equal(lockedDayTime.status, 403);
    assert.equal(lockedDayTime.body.code, "LOCKED");

    for (let i = 0; i < 4; i += 1) {
      const beat = await student.agent
        .post("/api/study-time")
        .send({ day: 2, node: "listening", seconds: 15 });
      assert.equal(beat.status, 201);
    }
    const tooFast = await student.agent
      .post("/api/study-time")
      .send({ day: 2, node: "listening", seconds: 15 });
    assert.equal(tooFast.status, 429);
    const tracked = await student.agent.get("/api/daily-progress?hari=2");
    assert.equal(tracked.body.trackedMinutes, 1);
    assert.equal(tracked.body.minutes, 1);

    for (const node of ["listening", "structure", "written", "additional"]) {
      const res = await student.agent
        .post(`/api/blueprint/nodes/2/${node}/complete`)
        .send({});
      assert.equal(res.status, 200, node);
    }

    const daily = await student.agent.get("/api/daily-progress?hari=2");
    assert.equal(daily.status, 200);
    assert.equal(daily.body.targetMinutes, 180);
    assert.equal(daily.body.minutes, 180);
    assert.equal(daily.body.complete, true);
    assert.equal(daily.body.gameOptional, true);
    assert.equal(daily.body.gameMinutes, 0);
    assert.equal(daily.body.completedCurricula, 4);

    const after = await student.agent.get("/api/blueprint/days/2/nodes");
    const afterByKey = Object.fromEntries(
      after.body.nodes.map((node) => [node.key, node]),
    );
    assert.equal(afterByKey.additional.status, "completed");
    assert.equal(afterByKey.roblox.status, "available");

    const progress = await student.agent.get("/api/blueprint/progress");
    assert.equal(progress.body.days["2"].additional, true);
  } finally {
    c.close();
  }
});

test("teacher feedback is CRUD for staff and visible only to the owning student", async () => {
  const { c, guru, student } = await setup();
  try {
    const empty = await student.agent.get("/api/feedback/me");
    assert.equal(empty.status, 200);
    assert.equal(empty.body.feedback, null);

    const denied = await student.agent
      .put(`/api/feedback/${student.user.id}`)
      .send({ motivation: "Hack" });
    assert.equal(denied.status, 403);

    const saved = await guru.agent
      .put(`/api/feedback/${student.user.id}`)
      .send({
        motivation: "Terus semangat!",
        appreciation: "Progres bagus.",
        note: "Kerjakan listening tiap hari.",
        evaluation: "Structure masih lemah.",
        recommendation: "Ulangi modul structure.",
      });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.feedback.motivation, "Terus semangat!");

    const own = await student.agent.get("/api/feedback/me");
    assert.equal(own.status, 200);
    assert.equal(own.body.feedback.recommendation, "Ulangi modul structure.");

    const other = await register(c.app, "Murid Lain");
    const otherMe = await other.agent.get("/api/feedback/me");
    assert.equal(otherMe.body.feedback, null);

    const invalid = await guru.agent
      .put(`/api/feedback/${student.user.id}`)
      .send({ motivation: "" });
    // Previously stored values remain, so this update stays valid.
    assert.equal(invalid.status, 200);
    const deleted = await guru.agent
      .delete(`/api/feedback/${student.user.id}`)
      .send({});
    assert.equal(deleted.status, 200);
    assert.equal((await student.agent.get("/api/feedback/me")).body.feedback, null);
  } finally {
    c.close();
  }
});

test("personalized Curriculum 4 supports add, duplicate guard, reorder, remove, student view, and quiz completion", async () => {
  const { c, guru, student, cycleId } = await setup();
  try {
    const ids = seedQuestions(c.db, 3);
    const added = await guru.agent
      .post("/api/personalized")
      .send({ cycleId, userId: student.user.id, questionId: ids[0] });
    assert.equal(added.status, 201);
    const duplicate = await guru.agent
      .post("/api/personalized")
      .send({ cycleId, userId: student.user.id, questionId: ids[0] });
    assert.equal(duplicate.status, 409);
    assert.equal(duplicate.body.code, "DUPLICATE");

    for (const questionId of [ids[1], ids[2]]) {
      const res = await guru.agent
        .post("/api/personalized")
        .send({ cycleId, userId: student.user.id, questionId });
      assert.equal(res.status, 201);
    }
    const list = await guru.agent.get(
      `/api/personalized?userId=${student.user.id}&cycleId=${cycleId}`,
    );
    assert.equal(list.body.items.length, 3);
    const reordered = [list.body.items[2], list.body.items[0], list.body.items[1]];
    const patch = await guru.agent
      .patch("/api/personalized/reorder")
      .send({
        userId: student.user.id,
        cycleId,
        ids: reordered.map((item) => item.id),
      });
    assert.equal(patch.status, 200);

    const mine = await student.agent.get("/api/personalized/me");
    assert.equal(mine.status, 200);
    assert.deepEqual(
      mine.body.items.map((item) => item.questionId),
      reordered.map((item) => item.questionId),
    );
    assert.equal(mine.body.items[0].prompt, "Question 3?");
    assert.equal(mine.body.items[0].accepted, undefined);

    // Complete C1-C3 first so the personalized quiz also completes C4.
    for (const node of ["listening", "structure", "written"]) {
      const res = await student.agent
        .post(`/api/blueprint/nodes/2/${node}/complete`)
        .send({});
      assert.equal(res.status, 200);
    }
    const started = await student.agent
      .post("/api/quiz-sessions")
      .send({ personalized: true, day: 2 });
    assert.equal(started.status, 201);
    assert.equal(started.body.total, 3);
    assert.equal(started.body.subject, "personalized");
    let session = started.body;
    let step = 0;
    while (!session.completed) {
      const answer = await student.agent
        .post(`/api/quiz-sessions/${session.id}/answer`)
        .send({
          step,
          answer: "A",
          requestId: randomUUID(),
        });
      assert.equal(answer.status, 200);
      assert.equal(answer.body.correct, true);
      step += 1;
      session = (
        await student.agent.get(`/api/quiz-sessions/${session.id}`)
      ).body;
      if (session.completed) break;
      assert.ok(step < 10);
    }
    assert.equal(session.completed, true);
    const daily = await student.agent.get("/api/daily-progress?hari=2");
    assert.equal(daily.body.minutes, 180);

    const removed = await guru.agent
      .delete(`/api/personalized/${reordered[2].id}`)
      .send({});
    assert.equal(removed.status, 200);
    const remaining = await student.agent.get("/api/personalized/me");
    assert.equal(remaining.body.items.length, 2);
  } finally {
    c.close();
  }
});

test("bulk material import validates rows, reports duplicates, and parses CSV/XLSX", async () => {
  const { c, guru } = await setup();
  try {
    const csv = [
      "title,type,section,curriculum,body,url,description",
      "Reading Pagi,text,reading,4,Baca kalimat pertama.,,Ringkasan",
      "Reading Pagi,text,reading,4,Duplikat.,,Duplikat",
      "Video Salah,video,invalid,1,,https://example.test/a.mp4,Salah mapel",
      "Listening Video,video,listening,1,,https://example.test/a.mp4,Video",
    ].join("\n");
    const res = await guru.agent
      .post("/api/materials/bulk")
      .send({ csv, filename: "import.csv" });
    assert.equal(res.status, 201);
    assert.equal(res.body.created, 2);
    assert.equal(res.body.skipped, 1);
    assert.equal(res.body.failed, 1);
    assert.equal(res.body.report[0].status, "created");
    assert.equal(res.body.report[2].status, "failed");

    const again = await guru.agent
      .post("/api/materials/bulk")
      .send({ csv, filename: "import.csv" });
    assert.equal(again.body.created, 0);
    assert.equal(again.body.skipped, 3);
    assert.equal(again.body.failed, 1);

    const listed = await guru.agent.get("/api/materials?curriculum=4");
    assert.equal(listed.body.materials.length, 1);
    assert.equal(listed.body.materials[0].curriculum, 4);

    const patch = await guru.agent
      .patch(`/api/materials/${listed.body.materials[0].id}`)
      .send({ title: "Reading Pagi Revisi" });
    assert.equal(patch.status, 200);
    assert.equal(patch.body.material.title, "Reading Pagi Revisi");

    // Minimal stored ZIP to prove the XLSX parser reads sheet1 + sharedStrings.
    const shared = `<?xml version="1.0"?><sst><si><t>title</t></si><si><t>type</t></si><si><t>section</t></si><si><t>body</t></si><si><t>Xlsx Materi</t></si><si><t>text</t></si><si><t>reading</t></si><si><t>Isi dari excel</t></si><si><t>Xlsx Sheet 2</t></si><si><t>Isi sheet kedua</t></si></sst>`;
    const sheet = `<?xml version="1.0"?><worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c></row><row r="2"><c r="A2" t="s"><v>4</v></c><c r="B2" t="s"><v>5</v></c><c r="C2" t="s"><v>6</v></c><c r="D2" t="s"><v>7</v></c></row></sheetData></worksheet>`;
    const sheet2 = `<?xml version="1.0"?><worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c></row><row r="2"><c r="A2" t="s"><v>8</v></c><c r="B2" t="s"><v>5</v></c><c r="C2" t="s"><v>6</v></c><c r="D2" t="s"><v>9</v></c></row></sheetData></worksheet>`;
    const zipSingle = buildStoredZip({
      "xl/sharedStrings.xml": Buffer.from(shared),
      "xl/worksheets/sheet1.xml": Buffer.from(sheet),
    });
    const zip = buildStoredZip({
      "xl/sharedStrings.xml": Buffer.from(shared),
      "xl/worksheets/sheet1.xml": Buffer.from(sheet),
      "xl/worksheets/sheet2.xml": Buffer.from(sheet2),
    });
    const parsed = parseXlsx(zipSingle);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[1][0], "Xlsx Materi");
    assert.equal(parsed[1][3], "Isi dari excel");
    const multi = parseXlsx(zip);
    assert.equal(multi.length, 3);
    assert.equal(multi[2][0], "Xlsx Sheet 2");

    const uploadXlsx = await guru.agent
      .post("/api/materials/bulk")
      .attach("file", zipSingle, {
        filename: "materials.xlsx",
        contentType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
    assert.equal(uploadXlsx.status, 201);
    assert.equal(uploadXlsx.body.created, 1);
  } finally {
    c.close();
  }
});

test("cycle enrollment blocks active cycle but transfers finished cycle", async () => {
  const { c, guru, student, cycleId } = await setup();
  try {
    const blocked = await guru.agent.post("/api/cycles").send({
      name: "Cycle Baru",
      startDate: "2026-12-14",
      endDate: "2026-12-20",
      studentIds: [student.user.id],
    });
    assert.equal(blocked.status, 201);
    assert.equal(blocked.body.enrolledCount, 0);
    assert.equal(blocked.body.skipped.length, 1);
    assert.match(blocked.body.skipped[0].reason, /cycle aktif/i);

    // Simulate the old cycle having finished before today.
    c.db
      .prepare("UPDATE cycles SET day1_date='2026-12-01' WHERE id=?")
      .run(cycleId);
    c.db
      .prepare("UPDATE enrollments SET day1_date='2026-12-01' WHERE cycle_id=?")
      .run(cycleId);

    const cyclesAfterExpiry = await guru.agent.get("/api/cycles");
    const oldProjected = cyclesAfterExpiry.body.cycles.find(
      (item) => item.id === cycleId,
    );
    assert.equal(oldProjected.effectiveStatus, "expired");
    assert.equal(oldProjected.periodEndDate, "2026-12-07");

    const enrollExpired = await guru.agent
      .post(`/api/cycles/${cycleId}/enroll`)
      .send({ userId: student.user.id });
    assert.equal(enrollExpired.status, 409);
    assert.equal(enrollExpired.body.code, "CYCLE_FINISHED");

    const transferred = await guru.agent.post("/api/cycles").send({
      name: "Cycle Transfer",
      startDate: "2026-12-15",
      endDate: "2026-12-21",
      studentIds: [student.user.id],
    });
    assert.equal(transferred.status, 201);
    assert.equal(transferred.body.enrolledCount, 1);
    assert.equal(transferred.body.skipped.length, 0);

    const old = c.db
      .prepare("SELECT status FROM enrollments WHERE cycle_id=?")
      .get(cycleId);
    assert.equal(old.status, "completed");
    const active = c.db
      .prepare(
        "SELECT cycle_id FROM enrollments WHERE user_id=? AND status='active'",
      )
      .all(student.user.id);
    assert.equal(active.length, 1);
    assert.equal(active[0].cycle_id, transferred.body.cycle.id);

    const closed = await guru.agent
      .patch(`/api/cycles/${cycleId}`)
      .send({ status: "closed" });
    assert.equal(closed.status, 200);
    assert.equal(closed.body.cycle.effectiveStatus, "closed");
  } finally {
    c.close();
  }
});

test("media upload streams with range support and inline disposition, and staff cycle management works", async () => {
  const { c, admin, guru, student, cycleId } = await setup();
  try {
    const upload = await guru.agent
      .post("/api/media/upload")
      .field("title", "Video Privat")
      .field("section", "listening")
      .field("kind", "video")
      .field("curriculum", "1")
      .field("description", "Video streaming aman")
      .attach("file", Buffer.from("0123456789ABCDEF"), {
        filename: "clip.mp4",
        contentType: "video/mp4",
      });
    assert.equal(upload.status, 201);
    assert.match(upload.body.material.url, /^\/api\/media\/.+\/stream$/);
    assert.equal(upload.body.material.curriculum, 1);

    const beforeAssign = await student.agent.get(upload.body.material.url);
    assert.equal(beforeAssign.status, 403);
    assert.equal(beforeAssign.body.code, "MEDIA_NOT_ASSIGNED");

    const assignMedia = await guru.agent.post("/api/assignments").send({
      cycleId,
      day: 2,
      kind: "material",
      refId: upload.body.material.id,
      curriculum: 1,
    });

    const stream = await student.agent
      .get(upload.body.material.url)
      .set("Range", "bytes=4-7");
    assert.equal(stream.status, 206);
    assert.equal(stream.body.toString(), "4567");
    assert.equal(stream.headers["accept-ranges"], "bytes");
    assert.equal(stream.headers["content-disposition"], "inline");
    const suffix = await student.agent
      .get(upload.body.material.url)
      .set("Range", "bytes=-4");
    assert.equal(suffix.status, 206);
    assert.equal(suffix.body.toString(), "CDEF");

    const unauth = await request(c.app)
      .get(upload.body.material.url)
      .set("Range", "bytes=0-1");
    assert.equal(unauth.status, 401);

    const directory = await guru.agent.get("/api/students");
    assert.equal(directory.status, 200);
    assert.ok(
      directory.body.students.some((st) => st.userId === student.user.id),
    );
    const studentDirectory = await student.agent.get("/api/students");
    assert.equal(studentDirectory.status, 403);

    const second = await register(c.app, "Murid Dua");
    const created = await guru.agent.post("/api/cycles").send({
      name: "Batch Baru",
      startDate: "2026-12-14",
      endDate: "2026-12-20",
      studentIds: [second.user.id],
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.cycle.name, "Batch Baru");
    assert.equal(created.body.cycle.endDate, "2026-12-20");
    assert.equal(created.body.enrolledCount, 1);
    const newCycleId = created.body.cycle.id;
    const list = await guru.agent.get(`/api/cycles/${newCycleId}/students`);
    assert.equal(list.status, 200);
    assert.equal(list.body.students.length, 1);
    assert.equal(list.body.students[0].userId, second.user.id);

    const extra = await register(c.app, "Murid Tiga");
    const enroll = await guru.agent
      .post(`/api/cycles/${newCycleId}/enroll`)
      .send({ userId: extra.user.id });
    assert.equal(enroll.status, 201);

    const assign = await guru.agent.post("/api/assignments").send({
      cycleId: newCycleId,
      day: 2,
      kind: "material",
      refId: upload.body.material.id,
      curriculum: 4,
    });
    assert.equal(assign.status, 201);
    assert.equal(assign.body.assignment.curriculum, 4);

    const deleted = await guru.agent
      .delete(`/api/materials/${upload.body.material.id}`)
      .send({});
    assert.equal(deleted.status, 200);
    const gone = await student.agent.get(upload.body.material.url);
    assert.equal(gone.status, 404);
  } finally {
    c.close();
  }
});

function buildStoredZip(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const nameBuf = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(content.length, 18);
    local.writeUInt32LE(content.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    localParts.push(local, nameBuf, content);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(content.length, 20);
    central.writeUInt32LE(content.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuf);
    offset += local.length + nameBuf.length + content.length;
  }
  const centralBuf = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, centralBuf, end]);
}
