import test from "node:test";
import assert from "node:assert/strict";
import {
  assertSchemaCompatible,
  snapshotRowsByOldColumns,
} from "./helpers/schema-compat.js";
import request from "supertest";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { createApp } from "../server/app.js";
import { findCourse } from "../server/catalog.js";
import { copyV18Runtime } from "./helpers/v18-runtime.js";
import {
  learner,
  select,
  begin,
  answer,
  finish,
  dashboard,
} from "./helpers/review-fixtures.js";
const now = () => Date.parse("2026-10-25T03:00:00Z"),
  schema = (c) =>
    c.db
      .prepare(
        "SELECT name,sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name",
      )
      .all(),
  rows = (c) =>
    Object.fromEntries(
      c.db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
        )
        .all()
        .map(({ name }) => [
          name,
          c.db.prepare("SELECT * FROM " + name + " ORDER BY rowid").all(),
        ]),
    );
async function predecessor(prefix) {
  mkdirSync("tests/.tmp", { recursive: true });
  const dir = mkdtempSync(resolve("tests/.tmp/" + prefix)),
    dbPath = join(dir, "data.sqlite");
  copyV18Runtime(dir);
  return {
    dir,
    dbPath,
    factory: await import(pathToFileURL(join(dir, "server/app.js")).href),
    catalog: await import(pathToFileURL(join(dir, "server/catalog.js")).href),
  };
}
for (const cid of ["ielts-academic", "ielts-general-training"])
  test(
    "actual v1.8 " +
      cid +
      " Reading history resumes and grows into typed Listening without schema or ownership drift",
    async () => {
      const f = await predecessor(cid + "-v18-"),
        course = f.catalog.findCourse(cid);
      let old = f.factory.createApp({ dbPath: f.dbPath, now }),
        current;
      try {
        assert.equal(course.lessons.length, 6);
        const { agent: a, cookie, user } = await learner(old.app);
        await select(a, cid);
        for (const l of course.lessons.slice(0, 5))
          await finish(a, await begin(a, l), l);
        let s = await begin(a, course.lessons[5]);
        s = (await answer(a, s, course.lessons[5])).state;
        s = (await answer(a, s, course.lessons[5], true)).state;
        assert.equal(s.step, 2);
        assert.equal(s.hearts, 4);
        assert.equal(
          old.db.prepare("SELECT count(*) n FROM lesson_reviews").get().n,
          5,
        );
        const before = rows(old),
          sql = schema(old);
        old.close();
        old = null;
        current = createApp({ dbPath: f.dbPath, now });
        assertSchemaCompatible(sql, schema(current));
        assert.deepEqual(snapshotRowsByOldColumns(current.db, before), before);
        let b = request.agent(current.app).set("Cookie", cookie),
          d = await dashboard(b);
        assert.equal(d.totalLessons, 8);
        assert.equal(d.completedLessons, 5);
        assert.equal(d.review.upcomingCount, 5);
        assert.equal(d.review.baselineCount, 0);
        const resumed = (await b.get(`/api/attempts/${s.id}`)).body;
        assert.deepEqual(resumed, s);
        await finish(b, resumed, course.lessons[5]);
        for (const l of findCourse(cid).lessons.filter(
          (l) => l.unitId === cid + "-v1-u3",
        ))
          await finish(b, await begin(b, l), l);
        d = await dashboard(b);
        assert.equal(d.completedLessons, 8);
        assert.equal(d.user.xp, 160);
        assert.equal(d.user.hearts, 4);
        assert.equal(d.review.dueCount, 1);
        assert.equal(d.review.upcomingCount, 7);
        const reviews = current.db
          .prepare(
            "SELECT * FROM lesson_reviews WHERE user_id=? ORDER BY lesson_id",
          )
          .all(user.id);
        current.close();
        current = null;
        current = createApp({ dbPath: f.dbPath, now });
        b = request.agent(current.app).set("Cookie", cookie);
        assert.deepEqual(
          current.db
            .prepare(
              "SELECT * FROM lesson_reviews WHERE user_id=? ORDER BY lesson_id",
            )
            .all(user.id),
          reviews,
        );
        assert.equal((await dashboard(b)).completedLessons, 8);
        await select(
          b,
          cid === "ielts-academic"
            ? "ielts-general-training"
            : "ielts-academic",
        );
        d = await dashboard(b);
        assert.equal(d.completedLessons, 0);
        assert.equal(d.review.recommendations.length, 0);
        assert.equal(d.user.xp, 160);
      } finally {
        old?.close();
        current?.close();
        rmSync(f.dir, { recursive: true, force: true });
      }
    },
  );
test("actual v1.8 TOEIC choice audio retains its captured bytes and exact receipt through typed-audio admission change", async () => {
  const f = await predecessor("toeic-v18-retained-"),
    course = f.catalog.findCourse("toeic-lr");
  let old = f.factory.createApp({ dbPath: f.dbPath, now }),
    current;
  const binary = (res, done) => {
    const chunks = [];
    res.on("data", (b) => chunks.push(b));
    res.on("end", () => done(null, Buffer.concat(chunks)));
  };
  try {
    const { agent: a, cookie } = await learner(old.app);
    await select(a, course.id);
    for (const l of course.lessons.slice(0, 6))
      await finish(a, await begin(a, l), l);
    const l = course.lessons[6];
    let s = await begin(a, l);
    const first = await answer(a, s, l);
    s = first.state;
    const q = l.questions[1],
      url = `/api/attempts/${s.id}/audio/${q.id}`,
      media = await a.get(url).buffer(true).parse(binary);
    assert.equal(media.status, 200);
    assert.equal(
      createHash("sha256").update(media.body).digest("hex"),
      q.audio.sha256,
    );
    const before = rows(old),
      sql = schema(old);
    old.close();
    old = null;
    current = createApp({ dbPath: f.dbPath, now });
    assertSchemaCompatible(sql, schema(current));
    assert.deepEqual(snapshotRowsByOldColumns(current.db, before), before);
    const b = request.agent(current.app).set("Cookie", cookie);
    assert.deepEqual((await b.get(`/api/attempts/${s.id}`)).body, s);
    const played = await b.get(url).buffer(true).parse(binary);
    assert.equal(played.status, 200);
    assert.deepEqual(played.body, media.body);
    assert.deepEqual(
      (await b.post(`/api/attempts/${s.id}/answer`).send(first.payload)).body,
      first.receipt,
    );
    assert.deepEqual(
      first.receipt.audioTranscript,
      l.questions[0].audio.transcript,
    );
    assert.deepEqual(snapshotRowsByOldColumns(current.db, before), before);
    await finish(b, s, l);
    const d = await dashboard(b);
    assert.equal(d.completedLessons, 7);
    assert.equal(d.user.xp, 140);
    assert.equal(d.review.upcomingCount, 7);
  } finally {
    old?.close();
    current?.close();
    rmSync(f.dir, { recursive: true, force: true });
  }
});
