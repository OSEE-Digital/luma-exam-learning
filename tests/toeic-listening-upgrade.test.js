import test from "node:test";
import assert from "node:assert/strict";
import {
  assertSchemaCompatible,
  snapshotRowsByOldColumns,
} from "./helpers/schema-compat.js";
import request from "supertest";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { createApp } from "../server/app.js";
import { findCourse } from "../server/catalog.js";
import { copyV17Runtime } from "./helpers/v17-runtime.js";
import {
  learner,
  select,
  begin,
  answer,
  finish,
  dashboard,
} from "./helpers/review-fixtures.js";
const now = () => Date.parse("2026-10-25T03:00:00Z");
const schema = (c) =>
  c.db
    .prepare(
      "SELECT name,sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name",
    )
    .all();
const rows = (c) =>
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
async function oldFixture(prefix) {
  mkdirSync("tests/.tmp", { recursive: true });
  const dir = mkdtempSync(resolve("tests/.tmp/" + prefix)),
    dbPath = join(dir, "data.sqlite");
  copyV17Runtime(dir);
  const factory = await import(pathToFileURL(join(dir, "server/app.js")).href),
    catalog = await import(pathToFileURL(join(dir, "server/catalog.js")).href);
  return { dir, dbPath, factory, catalog };
}
test("actual v1.7 TOEIC history and active evidence attempt upgrade into workplace audio without schema change", async () => {
  const f = await oldFixture("toeic-audio-upgrade-"),
    course = f.catalog.findCourse("toeic-lr");
  let old = f.factory.createApp({ dbPath: f.dbPath, now }),
    current;
  try {
    assert.equal(course.lessons.length, 6);
    const { agent: a, cookie, user } = await learner(old.app);
    await select(a, course.id);
    for (const l of course.lessons.slice(0, 2))
      await finish(a, await begin(a, l), l);
    let pending = await begin(a, course.lessons[2]);
    pending = (await answer(a, pending, course.lessons[2])).state;
    pending = (await answer(a, pending, course.lessons[2], true)).state;
    assert.equal(pending.step, 2);
    assert.equal(pending.hearts, 4);
    assert.equal(
      old.db.prepare("SELECT count(*) n FROM lesson_reviews").get().n,
      2,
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
    assert.equal(d.completedLessons, 2);
    assert.equal(d.review.upcomingCount, 2);
    assert.equal(d.review.baselineCount, 0);
    const resumed = (await b.get(`/api/attempts/${pending.id}`)).body;
    assert.deepEqual(resumed, pending);
    await finish(b, resumed, course.lessons[2]);
    for (const l of course.lessons.slice(3))
      await finish(b, await begin(b, l), l);
    const expanded = findCourse(course.id);
    for (const l of expanded.lessons.filter(
      (l) => l.unitId === course.id + "-v1-u3",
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
    await select(b, "ibt-current-2026");
    d = await dashboard(b);
    assert.equal(d.completedLessons, 0);
    assert.equal(d.review.recommendations.length, 0);
    assert.equal(d.user.xp, 160);
  } finally {
    old?.close();
    current?.close();
    rmSync(f.dir, { recursive: true, force: true });
  }
});
test("actual v1.7 active iBT audio retains its bytes transcript and exact receipt after manifest expansion", async () => {
  const f = await oldFixture("ibt-audio-retained-"),
    course = f.catalog.findCourse("ibt-current-2026");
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
    const lesson = course.lessons[6];
    let s = await begin(a, lesson);
    const first = await answer(a, s, lesson);
    s = first.state;
    const q = lesson.questions[1],
      url = `/api/attempts/${s.id}/audio/${q.id}`,
      original = await a.get(url).buffer(true).parse(binary);
    assert.equal(original.status, 200);
    assert.equal(
      createHash("sha256").update(original.body).digest("hex"),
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
    const read = (await b.get(`/api/attempts/${s.id}`)).body;
    assert.deepEqual(read, s);
    const media = await b.get(url).buffer(true).parse(binary);
    assert.equal(media.status, 200);
    assert.deepEqual(media.body, original.body);
    const replay = await b
      .post(`/api/attempts/${s.id}/answer`)
      .send(first.payload);
    assert.equal(replay.status, 200);
    assert.deepEqual(replay.body, first.receipt);
    assert.deepEqual(
      replay.body.audioTranscript,
      lesson.questions[0].audio.transcript,
    );
    assert.equal((await b.get(`/api/attempts/${s.id}`)).body.step, 1);
    await finish(b, read, lesson);
    let d = await dashboard(b);
    assert.equal(d.completedLessons, 7);
    assert.equal(d.user.xp, 140);
    assert.equal(d.review.upcomingCount, 7);
    await select(b, "toeic-lr");
    d = await dashboard(b);
    assert.equal(d.completedLessons, 0);
    assert.equal(d.review.recommendations.length, 0);
  } finally {
    old?.close();
    current?.close();
    rmSync(f.dir, { recursive: true, force: true });
  }
});
