import { openDatabase } from "../server/db.js";

const email = (process.argv[2] || "").trim().toLowerCase();
if (!email) {
  console.error("Usage: node scripts/make-admin.mjs <email>");
  process.exit(1);
}
const db = openDatabase(process.env.DB_PATH || "data/luma.sqlite");
const result = db
  .prepare("UPDATE users SET role='admin' WHERE email=?")
  .run(email);
db.close();
if (!result.changes) {
  console.error(
    `No user with email ${email}. Register that account in the app first, then run this again.`,
  );
  process.exit(1);
}
console.log(`Promoted to admin: ${email}`);
