import test from "node:test";
import assert from "node:assert/strict";
import { snapshotRowsByOldColumns } from "./helpers/schema-compat.js";
import request from "supertest";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createApp } from "../server/app.js";
import { copyV15Runtime } from "./helpers/v15-runtime.js";
import {
  learner,
  select,
  begin,
  answer,
  finish,
  dashboard,
} from "./helpers/review-fixtures.js";
test("actual v1.5 progress and active word attempt upgrade without invented historical reviews", async () => {
  const temp = resolve("tests/.tmp");
  mkdirSync(temp, { recursive: true });
  const dir = mkdtempSync(join(temp, "review-upgrade-")),
    dbPath = join(dir, "data.sqlite"),
    now = () => Date.parse("2026-10-25T03:00:00Z");
  let old, current;
  try {
    copyV15Runtime(dir);
    const prior = await import(pathToFileURL(join(dir, "server/app.js")).href),
      catalog = await import(
        pathToFileURL(join(dir, "server/catalog.js")).href
      ),
      course = catalog.examCourses.find((c) => c.id === "ibt-current-2026");
    old = prior.createApp({ dbPath, now });
    assert.equal(
      old.db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name='lesson_reviews'",
        )
        .get(),
      undefined,
    );
    const { agent: a, cookie, user } = await learner(old.app);
    await select(a, course.id);
    for (const l of course.lessons.slice(0, 2))
      await finish(a, await begin(a, l), l);
    let pending = await begin(a, course.lessons[2]);
    pending = (await answer(a, pending, course.lessons[2])).state;
    pending = (await answer(a, pending, course.lessons[2], true)).state;
    assert.equal(pending.step, 2);
    assert.equal(pending.hearts, 4);
    const names = old.db
        .prepare(
          "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
        )
        .all()
        .map((r) => r.name),
      before = Object.fromEntries(
        names.map((n) => [
          n,
          old.db.prepare("SELECT * FROM " + n + " ORDER BY rowid").all(),
        ]),
      );
    old.close();
    old = null;
    current = createApp({ dbPath, now });
    let b = request.agent(current.app).set("Cookie", cookie),
      d = await dashboard(b);
    assert.equal(d.completedLessons, 2);
    assert.equal(d.user.xp, 40);
    assert.equal(
      d.review.baselineCount,
      2,
      "Historical completions must be explicitly untracked",
    );
    assert.equal(d.review.dueCount, 0);
    assert.deepEqual(
      d.review.recommendations.map((r) => r.status),
      ["baseline", "baseline"],
    );
    assert.ok(
      d.review.recommendations.every(
        (r) =>
          r.dueDay === null &&
          r.lastMistakes === null &&
          r.lastCompletedDay === null,
      ),
    );
    assert.equal(
      current.db.prepare("SELECT count(*) n FROM lesson_reviews").get().n,
      0,
    );
    assert.deepEqual(snapshotRowsByOldColumns(current.db, before), before);
    const resumed = (await b.get(`/api/attempts/${pending.id}`)).body;
    assert.equal(resumed.step, 2);
    assert.deepEqual(resumed.question.completion, {
      prefix: "mea",
      missingLetters: 4,
    });
    await finish(b, resumed, course.lessons[2]);
    d = await dashboard(b);
    assert.equal(d.user.xp, 60);
    assert.equal(d.review.dueCount, 1);
    assert.equal(d.review.baselineCount, 2);
    assert.equal(d.review.recommendations[0].lessonId, course.lessons[2].id);
    assert.equal(d.review.recommendations[0].lastMistakes, 1);
    await finish(
      b,
      await begin(b, course.lessons[0], "practice"),
      course.lessons[0],
    );
    d = await dashboard(b);
    assert.equal(d.review.baselineCount, 1);
    assert.equal(d.review.upcomingCount, 1);
    assert.equal(d.user.hearts, 5);
    assert.equal(d.user.xp, 60);
    const rows = current.db
      .prepare(
        "SELECT * FROM lesson_reviews WHERE user_id=? ORDER BY lesson_id",
      )
      .all(user.id);
    current.close();
    current = null;
    current = createApp({ dbPath, now });
    b = request.agent(current.app).set("Cookie", cookie);
    d = await dashboard(b);
    assert.equal(d.review.baselineCount, 1);
    assert.equal(d.review.dueCount, 1);
    assert.equal(d.review.upcoming[0].dueDay, "2026-10-26");
    assert.deepEqual(
      current.db
        .prepare(
          "SELECT * FROM lesson_reviews WHERE user_id=? ORDER BY lesson_id",
        )
        .all(user.id),
      rows,
    );
    await select(b, "itp-level-1");
    assert.equal((await dashboard(b)).review.recommendations.length, 0);
  } finally {
    old?.close();
    current?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
