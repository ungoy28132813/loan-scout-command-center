import { z } from "zod";
import { aggregateScopeSchema } from "./aggregate-artifact-schema";
import { estimateHistoricalCohort } from "./historical-cohort-estimator";

const observation = z
  .object({
    scope: aggregateScopeSchema,
    observationId: z.string().min(1).max(200),
    applicantKey: z.string().min(1).max(200),
    snapshotAt: z.string(),
    submittedAt: z.string(),
    decidedAt: z.string(),
    decision: z.enum(["approved", "denied"]),
    approvedAmount: z.number().finite().positive().nullable(),
  })
  .strict();

const inputSchema = z
  .object({
    scope: aggregateScopeSchema,
    observations: z.array(observation).max(10000),
    splitAt: z.string(),
    evaluatedAt: z.string(),
  })
  .strict();

function scopeIdentity(scope: z.infer<typeof aggregateScopeSchema>) {
  return JSON.stringify([
    scope.productId,
    scope.policyVersion,
    scope.channel,
    scope.cohortVersion,
    scope.cohortKey,
    scope.amountKind,
  ]);
}

/** Local preparation only. Produce aggregate statistics, not a production release.
 * The caller must have independently authorized and reviewed the underlying cohort.
 * Raw observations, per-applicant dates and applicant identifiers never leave this function.
 */
export function prepareAggregateModelCandidate(input: unknown, now: Date) {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { status: "invalid_input" as const, candidate: null };
  const { scope, observations, splitAt, evaluatedAt } = parsed.data;
  const identity = scopeIdentity(scope);
  if (
    !Number.isFinite(now.getTime()) ||
    Date.parse(evaluatedAt) > now.getTime() ||
    observations.some((row) => scopeIdentity(row.scope) !== identity)
  )
    return { status: "invalid_input" as const, candidate: null };
  const fitted = estimateHistoricalCohort(
    observations.map(({ scope: rowScope, ...row }) => ({ ...rowScope, ...row })),
    scope,
    splitAt,
    evaluatedAt,
  );
  if (!fitted.approval)
    return { status: "withheld" as const, candidate: null, reason: fitted.reason };
  return {
    status: "pending_review" as const,
    candidate: {
      scope,
      reviewStatus: "pending_review" as const,
      evaluatedOn: evaluatedAt.slice(0, 10),
      trainCount: fitted.trainCount,
      holdoutCount: fitted.holdoutCount,
      approval: fitted.approval,
      funding: fitted.funding,
      fundingReason: fitted.fundingReason,
    },
  };
}
