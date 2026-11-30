import { z } from "zod";
import { REPORT_FIELDS, SCORE_MODELS } from "./labels";

export const aggregateCohortVersion = "report-aggregate-bands-v2";
const identifier = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
const integer = z.number().int().safe().nonnegative();
const finite = z.number().finite();
const band = (cap: number) => integer.max(cap).nullable();
const bureau = z.enum(["equifax", "experian", "transunion"]);
const model = z.enum(["loan_cash", "credit_limit"]);
const condition = z.tuple([identifier, z.enum(["pass", "unknown"])]);
const summaryBand = (key: string) =>
  band(
    key === "utilization_pct"
      ? 4
      : key === "months_since_bankruptcy"
        ? 10
        : key === "bankruptcy_on_file"
          ? 1
          : 5,
  );
const characteristics = z
  .array(band(20))
  .length(13)
  .refine((values) =>
    values.every(
      (value, index) =>
        value == null || value <= [10, 10, 10, 10, 5, 5, 5, 5, 10, 20, 20, 20, 20][index]!,
    ),
  );
const features = z.tuple([
  bureau,
  z.array(z.tuple([z.string(), band(20)])).max(SCORE_MODELS.length),
  z.array(z.tuple([z.string(), band(10)])).length(REPORT_FIELDS.length),
  band(4),
  characteristics.nullable(),
]);
const cohort = z.tuple([z.array(features).length(3), z.array(condition).min(1).max(200)]);
const policy = z.tuple([
  identifier,
  identifier,
  bureau.nullable(),
  z.string().max(100).nullable(),
  integer.nullable(),
  finite.nonnegative().nullable(),
  z.string().max(500).nullable(),
  identifier.nullable(),
  z.enum(["any", "individual"]).nullable(),
  z.boolean().nullable(),
  z.literal("verified_primary"),
  z.string().url().max(2048),
  z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  integer.positive(),
]);

function decoded(value: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

export const aggregateScopeSchema = z
  .object({
    productId: identifier,
    policyVersion: z.string().min(1).max(100000),
    channel: z.string().min(1).max(200),
    cohortVersion: z.literal(aggregateCohortVersion),
    cohortKey: z.string().min(1).max(100000),
    amountKind: model,
  })
  .strict()
  .refine((scope) => {
    const grouped = cohort.safeParse(decoded(scope.cohortKey));
    const encoded = z.array(z.string()).min(1).max(200).safeParse(decoded(scope.policyVersion));
    if (!grouped.success || !encoded.success) return false;
    if (JSON.stringify(grouped.data) !== scope.cohortKey) return false;
    if (JSON.stringify([...encoded.data].sort()) !== scope.policyVersion) return false;
    const policies = encoded.data.map((entry) => policy.safeParse(decoded(entry)));
    if (policies.some((entry) => !entry.success)) return false;
    const ids = policies.flatMap((entry) => (entry.success ? [entry.data[0]] : []));
    const [rows, states] = grouped.data;
    if (
      new Set(ids).size !== ids.length ||
      states.length !== ids.length ||
      new Set(states.map(([id]) => id)).size !== ids.length ||
      states.some(([id]) => !ids.includes(id)) ||
      states.some(([id], index) => index > 0 && id.localeCompare(states[index - 1]![0]) <= 0)
    )
      return false;
    return rows.every(([name, scores, summaries], index) => {
      const expected = ["equifax", "experian", "transunion"][index];
      const scoreIndexes = scores.map(([label]) => SCORE_MODELS.indexOf(label));
      return (
        name === expected &&
        scoreIndexes.every((n, i) => n >= 0 && (i === 0 || n > scoreIndexes[i - 1]!)) &&
        summaries.every(([key, value], i) => {
          return key === REPORT_FIELDS[i]?.[0] && summaryBand(key).safeParse(value).success;
        })
      );
    });
  });

const approvalSchema = z
  .object({
    probability: finite,
    interval95: z.tuple([finite, finite]),
    holdoutRate: finite,
    calibrationGap: finite,
    brier: finite,
  })
  .strict();

const fundingSchema = z
  .object({
    kind: model,
    lower: finite,
    median: finite,
    upper: finite,
    holdoutCoverage: finite,
    trainApprovedAmounts: integer,
    holdoutApprovedAmounts: integer,
  })
  .strict();

export const aggregateReleaseSchema = z
  .object({
    scope: aggregateScopeSchema,
    releaseId: identifier,
    dataOrigin: z.literal("authorized_aggregate"),
    reviewStatus: z.literal("released"),
    reviewRef: identifier,
    evaluatedOn: z.string(),
    reviewedOn: z.string(),
    expiresOn: z.string(),
    trainCount: integer,
    holdoutCount: integer,
    approval: approvalSchema,
    funding: fundingSchema.nullable(),
  })
  .strict();
