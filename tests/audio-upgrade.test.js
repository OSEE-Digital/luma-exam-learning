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
import { createApp } from "../server/app.js";
import { findCourse } from "../server/catalog.js";
import { copyV16Runtime } from "./helpers/v16-runtime.js";
import {
  learner,
  select,
  begin,
  answer,
  finish,
  dashboard,
} from "./helpers/review-fixtures.js";
test("actual v1.6 review history and active word session survive the first audio expansion", async () => {
  mkdirSync("tests/.tmp", { recursive: true });
  const dir = mkdtempSync(resolve("tests/.tmp/audio-upgrade-")),
    dbPath = join(dir, "data.sqlite"),
    now = () => Date.parse("2026-10-25T03:00:00Z");
  let old, current;
  try {
    copyV16Runtime(dir);
    const factory = await import(
        pathToFileURL(join(dir, "server/app.js")).href
      ),
      catalog = await import(
        pathToFileURL(join(dir, "server/catalog.js")).href
      ),
      course = catalog.findCourse("ibt-current-2026");
    old = factory.createApp({ dbPath, now });
    const { agent: a, cookie } = await learner(old.app);
    await select(a, course.id);
    for (const l of course.lessons.slice(0, 2))
      await finish(a, await begin(a, l), l);
    let s = await begin(a, course.lessons[2]);
    s = (await answer(a, s, course.lessons[2], true)).state;
    assert.equal(s.hearts, 4);
    assert.equal(
      old.db.prepare("SELECT count(*) n FROM lesson_reviews").get().n,
      2,
    );
    const tables = old.db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
        )
        .all()
        .map((r) => r.name),
      before = Object.fromEntries(
        tables.map((n) => [
          n,
          old.db.prepare("SELECT * FROM " + n + " ORDER BY rowid").all(),
        ]),
      ),
      schema = old.db
        .prepare(
          "SELECT name,sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name",
        )
        .all();
    old.close();
    old = null;
    current = createApp({ dbPath, now });
    const b = request.agent(current.app).set("Cookie", cookie);
    assertSchemaCompatible(
      schema,
      current.db
        .prepare(
          "SELECT name,sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name",
        )
        .all(),
    );
    assert.deepEqual(snapshotRowsByOldColumns(current.db, before), before);
    let d = await dashboard(b);
    assert.equal(d.totalLessons, 8);
    assert.equal(d.completedLessons, 2);
    assert.equal(d.review.upcomingCount, 2);
    assert.equal(d.review.baselineCount, 0);
    const resumed = (await b.get(`/api/attempts/${s.id}`)).body;
    assert.deepEqual(resumed, s);
    await finish(b, resumed, course.lessons[2]);
    for (const l of course.lessons.slice(3))
      await finish(b, await begin(b, l), l);
    const added = findCourse(course.id).lessons.filter(
      (l) => l.unitId === course.id + "-v1-u3",
    );
    for (const l of added) await finish(b, await begin(b, l), l);
    d = await dashboard(b);
    assert.equal(d.completedLessons, 8);
    assert.equal(d.user.xp, 160);
    assert.equal(d.review.dueCount, 1);
    assert.equal(d.review.upcomingCount, 7);
    assert.equal(d.review.baselineCount, 0);
    assert.equal(d.user.hearts, 4);
  } finally {
    old?.close();
    current?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
