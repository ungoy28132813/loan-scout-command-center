import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const migrationDir = fileURLToPath(new URL("../drizzle/migrations/", import.meta.url));
const journal = JSON.parse(readFileSync(resolve(migrationDir, "meta/_journal.json"), "utf8"));
if (!Array.isArray(journal.entries) || !journal.entries.length) {
  throw new Error("Migration journal entries missing");
}
const tags = new Set();
const times = new Set();
const expected = journal.entries.map((entry, index) => {
  if (
    entry.idx !== index ||
    !Number.isSafeInteger(entry.when) ||
    !/^[0-9]{4}_[a-z0-9_]+$/.test(entry.tag) ||
    tags.has(entry.tag) ||
    times.has(entry.when) ||
    (index > 0 && entry.when <= journal.entries[index - 1].when)
  ) {
    throw new Error("Invalid, duplicated or unordered migration journal entry at " + index);
  }
  tags.add(entry.tag);
  times.add(entry.when);
  const bytes = readFileSync(resolve(migrationDir, entry.tag + ".sql"));
  return {
    tag: entry.tag,
    created_at: entry.when,
    hash: createHash("sha256").update(bytes).digest("hex"),
  };
});
const liveFile = process.argv[2];
if (!liveFile) {
  // Public repository SQL file checksums only. Never includes application records.
  for (const entry of expected) console.log("MIGRATION_CHECKSUM " + JSON.stringify(entry));
  console.log("Migration files checked: " + expected.length);
} else {
  // Run locally with the result of the read-only journal SELECT, not a database connection.
  const input = JSON.parse(readFileSync(liveFile, "utf8"));
  const rows = Array.isArray(input) ? input : input.rows;
  if (!Array.isArray(rows)) throw new Error("Expected migration journal rows");
  const actual = new Map();
  for (const row of rows) {
    const when = Number(row.created_at);
    if (!Number.isSafeInteger(when) || !/^[a-f0-9]{64}$/.test(row.hash) || actual.has(when)) {
      throw new Error("Invalid or duplicate recorded migration metadata");
    }
    actual.set(when, row.hash);
  }
  const missing = expected.filter((e) => !actual.has(e.created_at)).map((e) => e.tag);
  const mismatched = expected
    .filter((e) => actual.has(e.created_at) && actual.get(e.created_at) !== e.hash)
    .map((e) => e.tag);
  const unexpected = [...actual.keys()].filter((when) => !times.has(when));
  const report = {
    expected: expected.length,
    recorded: actual.size,
    exactMatches: expected.length - missing.length - mismatched.length,
    missing,
    mismatched,
    unexpected,
    ready: !missing.length && !mismatched.length && !unexpected.length,
  };
  console.log(JSON.stringify(report, null, 2));
  if (!report.ready) process.exitCode = 1;
}
