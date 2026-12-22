import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";
import { installBlueprint } from "../server/blueprint.js";
import { installBlueprintNodes } from "../server/blueprintNodes.js";

const FIXED = Date.parse("2026-12-09T03:00:00.000Z");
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

async function setup({ nowMs = FIXED, day1Date = DAY1 } = {}) {
  let clock = nowMs;
  const c = createApp({ dbPath: ":memory:", now: () => clock });
  installBlueprint({
    app: c.app,
    db: c.db,
    now: c.now,
    requireUser: c.requireUser,
    requireRole: c.requireRole,
  });
  installBlueprintNodes({
    app: c.app,
    db: c.db,
    now: c.now,
    requireUser: c.requireUser,
    requireRole: c.requireRole,
  });
  const admin = await register(c.app, "Admin");
  c.db.prepare("UPDATE users SET role='admin' WHERE id=?").run(admin.user.id);
  const student = await register(c.app, "Siswa");
  const cycleRes = await admin.agent
    .post("/api/admin/cycles")
    .send({ day1Date });
  assert.equal(cycleRes.status, 201);
  const cycleId = cycleRes.body.cycle.id;
  const enrollRes = await admin.agent.post("/api/admin/enrollments").send({
    userId: student.user.id,
    cycleId,
  });
  assert.equal(enrollRes.status, 201);
  return {
    c,
    admin,
    student,
    cycleId,
    setNow: (ms) => {
      clock = ms;
    },
  };
}

async function enableBlueprint(c, admin, cycleId, patch = {}) {
  const res = await admin.agent
    .patch(`/api/admin/cycles/${cycleId}/blueprint`)
    .send({ enabled: true, ...patch });
  assert.equal(res.status, 200);
}

function seedBank(db) {
  const mat = db.prepare(
    "INSERT INTO bank_materials(id,kind,section,test_type,title,payload,created_at) VALUES(?,?,?,?,?,?,?)",
  );
  mat.run(
    "mat-v1",
    "video",
    "listening",
    null,
    "Video A",
    JSON.stringify({ youtube_id: "abc123", title: "Video A" }),
    FIXED,
  );
  mat.run(
    "mat-v2",
    "video",
    "structure",
    null,
    "Video B",
    JSON.stringify({ vimeo_id: "999", title: "Video B" }),
    FIXED + 1,
  );
  mat.run(
    "mat-g1",
    "grammar",
    "structure",
    null,
    "Grammar Present",
    JSON.stringify({ rule: "Gunakan base verb." }),
    FIXED + 2,
  );
  mat.run(
    "mat-l1",
    "lesson",
    "listening",
    null,
    "Lesson Listening",
    JSON.stringify({ theory: "Dengarkan dialog dengan teliti." }),
    FIXED + 3,
  );
  const q = db.prepare(
    "INSERT INTO question_bank(id,subject,payload,created_at) VALUES(?,?,?,?)",
  );
  q.run(
    "q-l1",
    "listening",
    JSON.stringify({
      title: "Audio Listening",
      audioUrl: "https://example.test/audio.mp3",
      prompt: "What is the topic?",
    }),
    FIXED,
  );
  for (let i = 1; i <= 12; i++)
    q.run(
      `q-w${String(i).padStart(2, "0")}`,
      "written",
      JSON.stringify({ prompt: `Written ${i}` }),
      FIXED + i,
    );
}

function addPreTest(db, userId, cycleId) {
  db.prepare(
    "INSERT INTO diagnostic_results(id,user_id,cycle_id,assessment_type,attempt_ref,created_at) VALUES(?,?,?,?,?,?)",
  ).run(randomUUID(), userId, cycleId, "pre_test", "pre-1", FIXED);
}

test("template endpoint returns 45-minute mixed-media session metadata", async () => {
  const { c, student } = await setup();
  try {
    const res = await student.agent.get("/api/blueprint/template");
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, {
      durationMin: 45,
      parts: ["video", "reading", "audio", "quiz"],
      quizMin: 5,
      quizMax: 10,
      transcriptToggle: true,
    });
  } finally {
    c.close();
  }
});

test("days read model lists Hari 0-7 roles, titles, and statuses", async () => {
  const { c, admin, student, cycleId } = await setup();
  try {
    await enableBlueprint(c, admin, cycleId);
    const res = await student.agent.get("/api/blueprint/days");
    assert.equal(res.status, 200);
    assert.equal(res.body.enabled, true);
    assert.equal(res.body.currentHari, 3);
    assert.equal(res.body.days.length, 8);
    const byHari = Object.fromEntries(res.body.days.map((d) => [d.hari, d]));
    for (let hari = 0; hari <= 7; hari++)
      assert.equal(byHari[hari].key, `hari${hari}`);
    assert.equal(byHari[0].role, "pre_test");
    assert.equal(byHari[0].title, "Pre-Test");
    assert.equal(byHari[0].status, "past");
    assert.equal(byHari[1].role, "live_briefing");
    assert.equal(byHari[1].title, "Live Briefing + Rapor Diagnostik");
    assert.equal(byHari[1].status, "past");
    for (let hari = 2; hari <= 6; hari++) {
      assert.equal(byHari[hari].role, "intensive");
      assert.equal(
        byHari[hari].title,
        `Hari ${hari}: Listening, Structure, Written, Additional, Roblox`,
      );
    }
    assert.equal(byHari[2].status, "past");
    assert.equal(byHari[3].status, "current");
    for (let hari = 4; hari <= 7; hari++)
      assert.equal(byHari[hari].status, "upcoming");
    assert.equal(byHari[7].role, "post_test");
    assert.equal(byHari[7].title, "Post-Test & Sertifikat");

    const outsider = await register(c.app, "Outsider");
    const denied = await outsider.agent.get("/api/blueprint/days");
    assert.equal(denied.status, 403);
    assert.equal(denied.body.code, "NOT_ENROLLED");
  } finally {
    c.close();
  }
});

test("hari 2 nodes are locked without pre_test, then expose five nodes when unlocked", async () => {
  const { c, admin, student, cycleId } = await setup();
  try {
    await enableBlueprint(c, admin, cycleId);
    seedBank(c.db);

    const locked = await student.agent.get("/api/blueprint/days/2/nodes");
    assert.equal(locked.status, 403);
    assert.equal(locked.body.code, "LOCKED");
    assert.deepEqual(locked.body.prerequisite, {
      type: "completion",
      requires: "pre_test",
    });

    addPreTest(c.db, student.user.id, cycleId);
    const res = await student.agent.get("/api/blueprint/days/2/nodes");
    assert.equal(res.status, 200);
    assert.equal(res.body.hari, 2);
    assert.equal(res.body.day, 2);
    assert.equal(res.body.dripPolicy, "completion");
    assert.equal(res.body.durationMin, 45);
    assert.equal(res.body.nodes.length, 5);
    assert.deepEqual(
      res.body.nodes.map((n) => n.key),
      ["listening", "structure", "written", "additional", "roblox"],
    );
    let byKey = Object.fromEntries(res.body.nodes.map((n) => [n.key, n]));
    for (const node of res.body.nodes) {
      assert.equal(node.durationMin, node.key === "roblox" ? 30 : 45);
      assert.equal(node.completed, false);
      assert.equal(
        node.status,
        node.key === "listening"
          ? "in_progress"
          : node.key === "roblox"
            ? "available"
            : "locked",
      );
    }

    for (const key of ["structure", "written", "additional"])
      assert.deepEqual(byKey[key].parts, {});
    for (const node of ["listening", "structure", "written", "additional"]) {
      const completed = await student.agent
        .post(`/api/blueprint/nodes/2/${node}/complete`)
        .send({});
      assert.equal(completed.status, 200);
    }
    const unlocked = await student.agent.get("/api/blueprint/days/2/nodes");
    byKey = Object.fromEntries(unlocked.body.nodes.map((n) => [n.key, n]));

    const listening = byKey.listening;
    assert.equal(listening.title, "Listening");
    assert.deepEqual(Object.keys(listening.parts).sort(), [
      "audio",
      "quiz",
      "reading",
      "video",
    ]);
    assert.deepEqual(listening.parts.video, {
      type: "video",
      title: "Video A",
      url: "https://www.youtube.com/watch?v=abc123",
    });
    assert.deepEqual(listening.parts.reading, {
      type: "reading",
      title: "Lesson Listening",
      body: "Dengarkan dialog dengan teliti.",
    });
    assert.deepEqual(listening.parts.audio, {
      type: "audio",
      title: "Audio Listening",
      audioUrl: "https://example.test/audio.mp3",
      transcript: "What is the topic?",
      transcriptToggle: true,
    });
    assert.deepEqual(listening.parts.quiz, {
      type: "quiz",
      subject: "listening",
      questionCount: 5,
      canStart: false,
      href: "#/quiz-session/listening",
    });

    assert.equal(byKey.structure.title, "Structure");
    assert.deepEqual(byKey.structure.parts.video, {
      type: "video",
      title: "Video B",
      url: "https://vimeo.com/999",
    });
    assert.equal(byKey.structure.parts.reading.body, "Gunakan base verb.");
    assert.equal(byKey.structure.parts.quiz.questionCount, 5);

    assert.equal(byKey.written.title, "Written");
    assert.equal(byKey.written.parts.quiz.questionCount, 10);

    assert.equal(byKey.additional.title, "Additional Materials");
    assert.equal(byKey.additional.parts.type, "additional");
    assert.equal(byKey.additional.parts.materials.length, 2);
    assert.deepEqual(Object.keys(byKey.additional.parts.materials[0]).sort(), [
      "id",
      "kind",
      "section",
      "summary",
      "title",
    ]);
    assert.equal(
      byKey.additional.parts.materials[0].summary,
      "Gunakan base verb.",
    );

    assert.equal(byKey.roblox.title, "Roblox Fun Activity");
    assert.deepEqual(byKey.roblox.parts, {
      type: "roblox",
      instructions:
        "Selesaikan tantangan di Roblox Map lalu masukkan Redeem Code di sini.",
    });

    for (const hari of [1, 7, "abc", "2.5"]) {
      const bad = await student.agent.get(`/api/blueprint/days/${hari}/nodes`);
      assert.equal(bad.status, 400);
    }
  } finally {
    c.close();
  }
});

test("completing nodes is idempotent, gated, and reflected in progress", async () => {
  const { c, admin, student, cycleId } = await setup();
  try {
    await enableBlueprint(c, admin, cycleId);
    seedBank(c.db);
    addPreTest(c.db, student.user.id, cycleId);

    const done = await student.agent
      .post("/api/blueprint/nodes/2/listening/complete")
      .send({});
    assert.equal(done.status, 200);
    assert.deepEqual(done.body, {
      ok: true,
      day: 2,
      node: "listening",
      completed: true,
    });
    const again = await student.agent
      .post("/api/blueprint/nodes/2/listening/complete")
      .send({});
    assert.equal(again.status, 200);

    const blockedAdditional = await student.agent
      .post("/api/blueprint/nodes/2/additional/complete")
      .send({});
    assert.equal(blockedAdditional.status, 403);
    assert.equal(blockedAdditional.body.code, "NODE_LOCKED");

    for (const node of ["structure", "written", "additional"]) {
      const doneNext = await student.agent
        .post(`/api/blueprint/nodes/2/${node}/complete`)
        .send({});
      assert.equal(doneNext.status, 200);
    }

    const roblox = await student.agent
      .post("/api/blueprint/nodes/2/roblox/complete")
      .send({});
    assert.equal(roblox.status, 400);
    assert.equal(roblox.body.code, "USE_REDEEM");
    assert.equal(roblox.body.error, "Selesaikan lewat Redeem Code.");

    assert.equal(
      (
        await student.agent
          .post("/api/blueprint/nodes/7/listening/complete")
          .send({})
      ).status,
      400,
    );
    assert.equal(
      (
        await student.agent
          .post("/api/blueprint/nodes/2/nope/complete")
          .send({})
      ).status,
      400,
    );

    const progress = await student.agent.get("/api/blueprint/progress");
    assert.equal(progress.status, 200);
    assert.deepEqual(Object.keys(progress.body.days), [
      "2",
      "3",
      "4",
      "5",
      "6",
    ]);
    assert.equal(progress.body.days["2"].listening, true);
    assert.equal(progress.body.days["2"].additional, true);
    assert.equal(progress.body.days["2"].structure, true);
    assert.equal(progress.body.days["2"].written, true);
    assert.equal(progress.body.days["2"].roblox, false);
    assert.equal(progress.body.days["3"].listening, false);

    const nodes = await student.agent.get("/api/blueprint/days/2/nodes");
    assert.equal(nodes.status, 200);
    const byKey = Object.fromEntries(nodes.body.nodes.map((n) => [n.key, n]));
    assert.equal(byKey.listening.completed, true);
    assert.equal(byKey.listening.status, "completed");
    assert.equal(byKey.structure.status, "completed");
    assert.equal(byKey.roblox.completed, false);
    assert.equal(byKey.roblox.status, "available");
  } finally {
    c.close();
  }
});

test("time drip policy unlocks Hari 2 at 00:00 WIB boundary", async () => {
  const { c, admin, student, cycleId, setNow } = await setup();
  try {
    await enableBlueprint(c, admin, cycleId, { drip_policy: "time" });
    setNow(Date.parse("2026-12-07T16:59:00.000Z"));
    const before = await student.agent.get("/api/blueprint/days/2/nodes");
    assert.equal(before.status, 403);
    assert.equal(before.body.code, "LOCKED");
    assert.deepEqual(before.body.prerequisite, {
      type: "time",
      date: "2026-12-08",
    });
    const blockedComplete = await student.agent
      .post("/api/blueprint/nodes/2/listening/complete")
      .send({});
    assert.equal(blockedComplete.status, 403);
    assert.equal(blockedComplete.body.code, "LOCKED");

    setNow(Date.parse("2026-12-07T17:00:00.000Z"));
    const onTarget = await student.agent.get("/api/blueprint/days/2/nodes");
    assert.equal(onTarget.status, 200);
    assert.equal(onTarget.body.dripPolicy, "time");
    assert.equal(onTarget.body.nodes.length, 5);
    const listening = onTarget.body.nodes.find(
      (node) => node.key === "listening",
    );
    assert.deepEqual(listening.parts.video, {
      type: "video",
      title: "Video pembelajaran",
      url: null,
    });
    assert.deepEqual(listening.parts.audio, {
      type: "audio",
      title: "Audio drill",
      audioUrl: null,
      transcript: "",
      transcriptToggle: true,
    });
    assert.equal(listening.parts.reading.body, "");
    assert.equal(listening.parts.quiz.questionCount, 5);
    const additional = onTarget.body.nodes.find(
      (node) => node.key === "additional",
    );
    assert.deepEqual(additional.parts, {});

    const completed = await student.agent
      .post("/api/blueprint/nodes/2/listening/complete")
      .send({});
    assert.equal(completed.status, 200);
  } finally {
    c.close();
  }
});
