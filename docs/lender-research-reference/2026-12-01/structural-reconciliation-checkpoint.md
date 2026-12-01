# Unrecorded migration structural reconciliation, 2026-12-01

This is additional evidence for the existing 48-of-56 migration journal finding. All 48 recorded SHA-256 checksums match the repository. No journal entries or live schema were modified.

The read-only query `scripts/owner-schema-migrations/20261201-unrecorded-migration-structural-check.sql` returned:

| Category | Matched / checked |
|---|---:|
| Column names, types, nullability | 18 / 18 |
| Named validated constraints | 20 / 20 |
| Function signatures, execution privileges, security mode, search path | 10 / 10 |
| Enabled triggers, event mask, function identity | 5 / 5 |
| Review-table RLS, policy and DML access | 2 / 2 |
| Metadata-review indexes | 2 / 2 |
| Security-invoker view access | 1 / 1 |
| Historical Prosper seed metadata | 1 / 2 |
| Total | 59 / 60 |

The original 0054 seed specified an effective date of 2026-09-02. The current approved_active candidate and active rule both have effective_date=null; the source version remains 2026-09-02. Treat this as a historical metadata difference requiring source review, not proof of an incorrect lender rule. Do not use a migration replay to overwrite subsequent reviewed data.

The query checks named constraint presence/validation, not byte-for-byte equivalence of every constraint expression; it checks trigger type/function identity, not every trigger WHEN expression. Earlier comparisons verified ten current function bodies. The read-only query does not verify every backfill or all historical DDL, and passing the checks is not sufficient authority to backfill the journal. Managed reconciliation remains required. The Amex minimum-request and privilege candidates have passed isolated PostgreSQL CI; neither is active in production.

## Production release check

PR #88 passed CI, merged, and Lovable reported the same source commit. Production publish was requested. A read-only browser inspection initially reported an unexpected release marker and commit that could not be found in GitHub. A subsequent independent, fresh raw HTML fetch of the public sign-in route returned HTTP 200 and both expected meta tags: release marker `2026-12-01-db-regression-checkpoint-1` and exact build SHA `291235258f3987a7104e8070c276053e1d06e0e1`. Production identity of that build is verified. The first browser observation was inconsistent and is not evidence of a development environment. Authenticated role and workflow testing remains separate.

No real client records, secrets, or production data changes were involved.
