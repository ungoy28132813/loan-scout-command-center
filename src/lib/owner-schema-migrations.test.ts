import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SOFI_RULES, sofiPrefix, type SofiRuleKey } from "./sofi-requirements";
import {
  AMEX_PERSONAL_ID,
  AMEX_PERSONAL_RULES,
  AMEX_PERSONAL_SOURCE,
  AMEX_PERSONAL_VERSION,
  amexPersonalInput,
  type AmexPersonalRuleKey,
} from "./amex-personal-requirements";

const root = "../../scripts/owner-schema-migrations/";
const read = (name: string) => readFileSync(new URL(root + name, import.meta.url), "utf8");
const migration = read("20261130-scoped-rule-keys.sql");
const staging = read("20261130-stage-scoped-candidates.sql");
const rollback = read("20261130-rollback-scoped-rule-keys.sql");
const supported = [
  ...Object.entries(SOFI_RULES)
    .filter(
      ([key]) =>
        key !== "sofi_business_checking_history" && key !== "sofi_business_request_range",
    )
    .map(([key, config]) => ({
      key,
      product: config.product,
      input: sofiPrefix(key as SofiRuleKey),
      version: config.version,
      threshold: config.threshold,
      source: config.source,
    })),
  ...Object.entries(AMEX_PERSONAL_RULES)
    // This historical package is immutable; the new request rule needs its own managed migration.
    .filter(([key]) => key !== "amex_personal_min_request")
    .map(([key, config]) => ({
      key,
      product: AMEX_PERSONAL_ID,
      input: amexPersonalInput(key as AmexPersonalRuleKey),
      version: AMEX_PERSONAL_VERSION,
      threshold: config.threshold,
      source: AMEX_PERSONAL_SOURCE,
    })),
];

describe("owner-authorized scoped rule schema package", () => {
  it("matches exactly the six implemented product, source, input and threshold tuples", () => {
    expect(supported).toHaveLength(6);
    for (const rule of supported) {
      const tuple = [
        `'${rule.key}'`,
        `'${rule.product}'::uuid`,
        `'${rule.input}'`,
        `'${rule.version}'`,
        `${rule.threshold}::numeric`,
        `'${rule.source}'`,
      ].join(",");
      expect(migration.replaceAll(", ", ",")).toContain(tuple);
      expect(staging).toContain(tuple);
      expect(rollback).toContain(`'${rule.key}'`);
    }
  });

  it("does not stage or authorize later request-specific rules", () => {
    expect(AMEX_PERSONAL_RULES.amex_personal_min_request.threshold).toBe(3500);
    expect(SOFI_RULES.sofi_business_request_range.threshold).toBe(2500);
    for (const sql of [migration, staging, rollback]) {
      expect(sql).not.toContain("sofi_business_request_range");
      expect(sql).not.toContain("amex_personal_min_request");
    }
  });

  it("defaults to an isolated dry run and preserves approval/security controls", () => {
    expect(migration).toContain("apply_changes constant boolean := false;");
    expect(migration).toContain("tested <> 182");
    expect(migration).toContain("before_security IS DISTINCT FROM after_security");
    expect(migration).toContain("INCLUDING CONSTRAINTS");
    for (const sql of [migration, staging, rollback]) {
      const statements = sql.replace(/^\s*--.*$/gm, "");
      expect(statements).not.toMatch(
        /(?:disable\s+row\s+level\s+security|alter\s+role|set\s+role|grant\s+|create\s+or\s+replace\s+function\s+public\.review_source_candidate|insert\s+into\s+public\.lender_rules|update\s+public\.lender_rules)/i,
      );
    }
    expect(staging).toContain("ON CONFLICT(seed_key) DO NOTHING");
    expect(staging).toContain("Active rules changed during staging; rollback");
    expect(staging).not.toContain("'approved_active'");
    expect(rollback).toContain("do not delete history");
  });
});
