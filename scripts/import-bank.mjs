import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { openDatabase, transact } from "../server/db.js";
import { newId } from "../server/auth.js";

const args = process.argv.slice(2);
const replace = args.includes("--replace");
const seedPath =
  args.find((a) => !a.startsWith("--")) || "content/bank/seed-toefl-itp.json";
const SUBJECTS = ["listening", "structure", "written", "reading"];

const validPayload = (p) =>
  p &&
  typeof p.prompt === "string" &&
  p.prompt.trim().length > 0 &&
  Array.isArray(p.options) &&
  p.options.length >= 1 &&
  p.options.every((o) => typeof o === "string") &&
  Array.isArray(p.accepted) &&
  p.accepted.length >= 1 &&
  p.accepted.every((a) => typeof a === "string") &&
  p.options.includes(p.accepted[0]);

const items = JSON.parse(readFileSync(seedPath, "utf8"));
if (!Array.isArray(items)) throw new Error("Seed harus berupa array.");
const db = openDatabase(process.env.DB_PATH || "data/luma.sqlite");
const hash = (subject, payload) =>
  createHash("sha256")
    .update(subject + "\n" + JSON.stringify(payload))
    .digest("hex");

let inserted = 0;
let skipped = 0;
let invalid = 0;
transact(db, () => {
  if (replace) {
    db.exec("DELETE FROM question_rotation");
    db.exec("DELETE FROM question_bank");
  }
  const seen = new Set(
    db
      .prepare("SELECT subject,payload FROM question_bank")
      .all()
      .map((r) => hash(r.subject, JSON.parse(r.payload))),
  );
  const insert = db.prepare(
    "INSERT INTO question_bank(id,subject,payload,created_at) VALUES(?,?,?,?)",
  );
  const now = Date.now();
  for (const item of items) {
    const subject = item?.subject;
    const payload = item?.payload;
    if (!SUBJECTS.includes(subject) || !validPayload(payload)) {
      invalid += 1;
      continue;
    }
    const h = hash(subject, payload);
    if (seen.has(h)) {
      skipped += 1;
      continue;
    }
    seen.add(h);
    insert.run(newId(), subject, JSON.stringify(payload), now);
    inserted += 1;
  }
});

const counts = {};
for (const s of SUBJECTS) {
  counts[s] = db
    .prepare("SELECT COUNT(*) n FROM question_bank WHERE subject=?")
    .get(s).n;
}
console.log(
  JSON.stringify({
    seed: seedPath,
    replace,
    inserted,
    skipped,
    invalid,
    total: db.prepare("SELECT COUNT(*) n FROM question_bank").get().n,
    counts,
  }),
);
db.close();
