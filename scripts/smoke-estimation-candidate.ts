import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { auditAggregateRegistry } from "../src/lib/aggregate-estimation-release";
import { releasedEstimationModels } from "../src/lib/released-estimation-models";
import { evaluateRule, type Facts, type Rule } from "../src/lib/match-engine";
import { reportCreditProfile } from "../src/lib/report-credit-profile";
import { reportAggregateScope } from "../src/lib/report-estimation-integration";

// Synthetic-only execution of the actual local command. Never use real records.
const fixtureDate = new Date("2025-11-29T12:00:00Z");
const product = {
  id: "synthetic-card",
  channel_scope: "synthetic-channel",
  amount_kind: "credit_limit",
};
const rule: Rule = {
  id: "synthetic-rule",
  product_id: product.id,
  rule_key: "min_score",
  bureau: "transunion",
  score_model: "FICO 8",
  lookback_months: null,
  threshold: 600,
  source_tier: "verified_primary",
  source_title: "Synthetic source",
  source_url: "https://example.com",
  verified_on: "2025-11-01",
  stale_after_days: 90,
};
const facts: Facts = {
  scores: (["transunion", "experian", "equifax"] as const).map((bureau) => ({
    bureau,
    model: "FICO 8",
    value: 701,
  })),
  bureau: {},
  answers: {},
  criticalWarnings: [],
  applicationMode: "individual",
};
const profile = reportCreditProfile(facts).map((row) => ({ ...row, characteristics: null }));
const scope = reportAggregateScope(
  product,
  [rule],
  profile,
  "individual",
  [evaluateRule(rule, facts, fixtureDate)],
  fixtureDate,
);
assert.ok(scope);
const observations = Array.from({ length: 150 }, (_, index) => {
  const later = index >= 100;
  const approved = index % 5 < 3;
  return {
    scope,
    observationId: `synthetic-observation-${index}`,
    applicantKey: `synthetic-applicant-${index}`,
    snapshotAt: later ? "2025-07-01T00:00:00.000Z" : "2025-01-01T00:00:00.000Z",
    submittedAt: later ? "2025-07-02T00:00:00.000Z" : "2025-01-02T00:00:00.000Z",
    decidedAt: later ? "2025-07-03T00:00:00.000Z" : "2025-01-03T00:00:00.000Z",
    decision: approved ? "approved" : "denied",
    approvedAmount: approved ? 5000 : null,
  };
});
const temp = await mkdtemp(join(tmpdir(), "loan-scout-estimation-synthetic-"));
try {
  const input = join(temp, "input.json");
  const output = join(temp, "candidate.json");
  const run = (source: string, destination: string) =>
    spawnSync(
      process.execPath,
      ["run", "scripts/prepare-estimation-candidate.ts", source, destination],
      { encoding: "utf8", timeout: 30000 },
    );
  await writeFile(
    input,
    JSON.stringify({
      scope,
      observations,
      splitAt: "2025-06-01T00:00:00.000Z",
      evaluatedAt: "2025-11-29T00:00:00.000Z",
    }),
  );
  const result = run(input, output);
  assert.equal(result.status, 0, "Candidate command must complete successfully.");
  const serialized = await readFile(output, "utf8");
  const candidate = JSON.parse(serialized);
  assert.equal(candidate.reviewStatus, "pending_review");
  assert.equal(candidate.approval.probability, 0.6);
  assert.equal(candidate.funding.median, 5000);
  assert.equal(candidate.trainCount, 100);
  assert.equal(candidate.holdoutCount, 50);
  assert.doesNotMatch(
    serialized,
    /synthetic-applicant-|observationId|snapshotAt|authorized_aggregate/,
  );
  assert.equal(run(input, output).status, 1, "Existing output must not be overwritten.");
  assert.equal(
    run(resolve("package.json"), join(temp, "rejected.json")).status,
    1,
    "Repository input must be refused.",
  );
  assert.equal(run(input, resolve("unused-synthetic-candidate.json")).status, 1);
  const audit = auditAggregateRegistry(releasedEstimationModels, new Date());
  assert.equal(audit.invalid, 0, "Production registry contains malformed releases.");
  assert.equal(audit.conflicts, 0, "Production registry contains duplicate releases.");
  console.log(
    `Synthetic candidate command passed; registry audit: ${audit.active} active, ${audit.expired} expired; no invalid or conflicting artifacts.`,
  );
} finally {
  await rm(temp, { recursive: true, force: true });
}
