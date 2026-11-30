# Aggregate estimation candidate preparation

The recommendation engine consumes reviewed, aggregate model releases only. This command prepares a pending-review candidate; it does not authorize a release, update production or collect new lender research.

Use an authorized, immutable dataset on a private local computer. Do not copy applicant-level observations to GitHub, Lovable AI, ChatGPT, or any public artifact. Input and output files must be outside the repository. The command does not call the network or print individual readings.

```sh
bun run scripts/prepare-estimation-candidate.ts /private/observations.json /private/candidate.json
```

Input: one JSON object with exactly `scope`, `observations`, `splitAt`, and `evaluatedAt`. Scope must be the canonical v2 result of `reportAggregateScope` for one product and policy. Each observation contains its own identical `scope`, opaque observation and applicant keys, UTC ISO timestamps `snapshotAt`, `submittedAt`, and `decidedAt`, `decision` (approved or denied), and `approvedAmount` (positive amount if applicable, otherwise null). Limit: 10,000 observations and 50 MB. Use only explicitly authorized records; dates and identifiers do not themselves establish authorization or immutable provenance.

The estimator checks chronology, repeated applicants, temporal holdout and sample support. It returns aggregate results only when its engineering checks pass. The candidate has `reviewStatus: pending_review`; it is deliberately incompatible with the production registry. Independently review source authorization, representativeness, data leakage, privacy, product scope and model validity before any separate owner-authorized release. Never register synthetic results as real data. The public repository is not a storage location for private cohort data; any public aggregate release requires explicit privacy and disclosure review. The current production registry remains empty.

CI runs the actual local candidate command using a synthetic temporary dataset and checks that the output is aggregate-only, existing output is not overwritten, repository paths are refused, and every registered release is structurally valid and nonduplicated. Expired releases are reported separately and remain unavailable at runtime. A passing check does not establish authorization, representativeness or real-world predictive accuracy.
