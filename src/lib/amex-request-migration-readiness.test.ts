import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  AMEX_PERSONAL_ID,
  AMEX_PERSONAL_RULES,
  AMEX_PERSONAL_SOURCE,
  AMEX_PERSONAL_VERSION,
  amexPersonalInput,
} from "./amex-personal-requirements";

const read = (path: string) => readFileSync(new URL("../../" + path, import.meta.url), "utf8");
const root = "scripts/owner-schema-migrations/";
const preflight = read(root + "20261201-amex-request-preflight.sql");
const dryRun = read(root + "20261201-amex-request-dry-run.sql");
const historical = read(root + "20261130-repeat-rule-keys.sql");

describe("Amex request migration readiness", () => {
  it("covers every repository journal timestamp and never mutates the migration history", () => {
    const journal = JSON.parse(read("drizzle/migrations/meta/_journal.json")) as {
      entries: { when: number; tag: string }[];
    };
    expect(journal.entries).toHaveLength(56);
    for (const { when, tag } of journal.entries)
      expect(preflight).toContain(`(${when}::bigint, '${tag}')`);
    expect(preflight).toContain("journal_ready");
    const statements = preflight.replace(/^\s*--.*$/gm, "");
    expect(statements).not.toMatch(
      /\b(?:insert|update|delete|alter|drop|truncate)\s+(?:into\s+|table\s+)?drizzle\./i,
    );
  });

  it("preserves all 32 prior rule keys and adds exactly one new scoped key", () => {
    const key = "amex_personal_min_request";
    const extract = (sql: string) => {
      const list = sql.match(/rule_keys constant text := \$keys\$(.*?)\$keys\$;/s)?.[1];
      return [...(list ?? "").matchAll(/'([^']+)'/g)].map((match) => match[1]);
    };
    const oldKeys = extract(historical);
    const newKeys = extract(dryRun);
    expect(oldKeys).toHaveLength(32);
    expect(newKeys).toEqual([...oldKeys, key]);
    for (const token of [
      AMEX_PERSONAL_ID,
      AMEX_PERSONAL_SOURCE,
      AMEX_PERSONAL_VERSION,
      amexPersonalInput(key),
      `threshold = ${AMEX_PERSONAL_RULES[key].threshold}`,
      "requires_verified_facts IS TRUE",
      "application_mode = 'individual'",
      "source_tier = 'verified_primary'",
      "evidence_status = 'primary_source_pending_owner'",
      "representable IS TRUE",
    ])
      expect(dryRun).toContain(token);
  });

  it("has no direct apply path, and tests only isolated synthetic tables", () => {
    expect(dryRun).toContain("apply_changes constant boolean := false;");
    expect(dryRun).toContain("Direct production apply disabled; managed migration required");
    expect(dryRun).toContain("tested <> 37");
    expect(dryRun).toContain("before_security IS DISTINCT FROM after_security");
    expect(dryRun).toContain("INCLUDING CONSTRAINTS");
    const statements = dryRun.replace(/^\s*--.*$/gm, "");
    expect(statements).not.toMatch(
      /(?:alter\s+table\s+public\.|insert\s+into\s+public\.|update\s+public\.|delete\s+from\s+public\.|disable\s+row\s+level\s+security|alter\s+role|set\s+role|grant\s+|create\s+or\s+replace\s+function\s+public\.review_source_candidate)/i,
    );
  });
});
