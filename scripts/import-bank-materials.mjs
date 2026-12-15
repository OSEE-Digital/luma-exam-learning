import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { openDatabase, transact } from "../server/db.js";
import { newId } from "../server/auth.js";

const args = process.argv.slice(2);
const replace = args.includes("--replace");
const seedPath =
  args.find((a) => !a.startsWith("--")) || "content/bank/seed-materials.json";
const KINDS = [
  "grammar",
  "lesson",
  "vocabulary",
  "strategy",
  "video",
  "writing",
  "listening",
  "pronunciation",
  "speaking",
  "band",
  "diagnostic",
];

const items = JSON.parse(readFileSync(seedPath, "utf8"));
if (!Array.isArray(items)) throw new Error("Seed harus berupa array.");
const db = openDatabase(process.env.DB_PATH || "data/luma.sqlite");
const hash = (it) =>
  createHash("sha256")
    .update(
      JSON.stringify([
        it.kind,
        it.section ?? null,
        it.test_type ?? null,
        it.title,
        it.payload,
      ]),
    )
    .digest("hex");

let inserted = 0;
let skipped = 0;
let invalid = 0;
transact(db, () => {
  if (replace) db.exec("DELETE FROM bank_materials");
  const seen = new Set(
    db
      .prepare(
        "SELECT kind,section,test_type,title,payload FROM bank_materials",
      )
      .all()
      .map((r) =>
        hash({
          kind: r.kind,
          section: r.section,
          test_type: r.test_type,
          title: r.title,
          payload: JSON.parse(r.payload),
        }),
      ),
  );
  const insert = db.prepare(
    "INSERT INTO bank_materials(id,kind,section,test_type,title,payload,created_at) VALUES(?,?,?,?,?,?,?)",
  );
  const now = Date.now();
  for (const it of items) {
    if (
      !it ||
      !KINDS.includes(it.kind) ||
      typeof it.title !== "string" ||
      !it.title.trim() ||
      !it.payload ||
      typeof it.payload !== "object"
    ) {
      invalid += 1;
      continue;
    }
    const h = hash(it);
    if (seen.has(h)) {
      skipped += 1;
      continue;
    }
    seen.add(h);
    insert.run(
      newId(),
      it.kind,
      it.section ?? null,
      it.test_type ?? null,
      it.title.trim(),
      JSON.stringify(it.payload),
      now,
    );
    inserted += 1;
  }
});

const counts = {};
for (const k of KINDS) {
  counts[k] = db
    .prepare("SELECT COUNT(*) n FROM bank_materials WHERE kind=?")
    .get(k).n;
}
console.log(
  JSON.stringify({
    seed: seedPath,
    replace,
    inserted,
    skipped,
    invalid,
    total: db.prepare("SELECT COUNT(*) n FROM bank_materials").get().n,
    counts,
  }),
);
db.close();
