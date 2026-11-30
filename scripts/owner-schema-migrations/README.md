# Owner-authorized scoped rule migration workflow

This package adds database representation for six existing, tested application rule types. It does not authorize credit, publish recommendations, modify owner permissions, or approve lender rules automatically.

## Important: managed versus direct SQL

Lovable owns the migration directories and generated schema/types. Use its supported managed migration workflow for future schema changes. The SQL in this directory is an explicit owner-authorized, narrowly scoped administrative package, kept outside the managed migration directories. If applied with Lovable's official direct SQL interface, it changes the live database without adding a managed migration-history entry. Lovable's documentation explicitly says to contact support to reconcile SQL-editor changes; do not insert or edit migration-journal records or copy this SQL into `drizzle/migrations/` or `supabase/migrations/` and run it a second time. See https://docs.lovable.dev/features/database#run-sql-queries and https://docs.lovable.dev/features/database#how-lovable-changes-your-database-structure.

No credentials, service-role keys or production database connection strings belong in GitHub or CI. There is no public migration endpoint, new privileged app RPC, or automated production DDL runner.

## Execution gates

1. Confirm project 7644a367-5d5b-4460-94f0-a1594863acc9 and the merged application code at 7054119bd3e2a43fac2f9f089798c5d8515fe5f7 or an reviewed descendant. Confirm the exact six rule definitions in `src/lib/sofi-requirements.ts` and `src/lib/amex-personal-requirements.ts`. SoFi checking history remains unsupported.
2. Run `20261130-scoped-rule-keys.sql` unchanged through the official project SQL interface. It defaults to dry run, creates empty temporary copies of the actual two tables with their check constraints, exercises 182 synthetic assertions, and refuses unexpected schema or security changes. No live client rows are used or copied. A successful dry run does not mean the production schema has changed.
3. Review and merge the package through GitHub CI. For this exact one-time change, with explicit owner approval, a privileged project editor may execute the reviewed SQL via the official Lovable administrative interface, replacing only `apply_changes constant boolean := false;` with `apply_changes constant boolean := true;`. Prefer managed migration application if available; direct execution is not a managed migration. The single transaction uses fail-fast locking, exact old-constraint checks, product/source-specific new constraints, security metadata and row-count comparisons. Any failure stops execution. If status is ambiguous, inspect actual constraints before considering a retry.
4. Verify both expanded allowlists and both new exact-scope constraints are present and validated; RLS, policies, audit triggers, table ACLs, and the owner review RPC must remain unchanged. Record the commit, observed result and reconciliation requirement. No managed journal modification.
5. Run `20261130-stage-scoped-candidates.sql` only after schema installation. It uses existing retained dated source notes, exact input/version/threshold scope, freshness checks, unique seed keys, and idempotent inserts. It refuses conflicting evidence or duplicate active rules. It leaves all six in normal source review unless previously reviewed, without changing the active-rule count.
6. Confirm actual deployed code and use the authenticated owner review interface to select and activate eligible candidates. The existing owner-only `review_source_candidate` RPC attributes each decision to the real owner. The batch UI is merged; older or unverified production runtimes must not be treated as confirmed. Never substitute a postgres session or fake auth claims for owner approval.
7. Recount live active rules and distinct covered products; actual approvals, not staged definitions, count. If all six candidates activate, expected baseline 9 active rules across 4 products becomes 15 across 6 products (subject to other real changes).

## Recovery

`20261130-rollback-scoped-rule-keys.sql` is a guarded reversal that restores the exact old allowlists, **only while no row references any of the six new keys**. It never deletes rows. Once candidates or rules reference the new keys, keep the historical evidence and use a separate reviewed retirement/managed schema change, not a destructive rollback. If a direct SQL change has been applied, contact Lovable support about reconciling its managed migration record. The live receipt must distinguish schema applied, pending candidates, owner activation, and publication/runtime verification.

## Initial execution record

- Dry-run SQL commit: 191e8774fd15b3377fd2d99a21f86c855d448628.
- Official Lovable connector returned without a SQL error. The temporary-table DDL caused a generic migration-history warning; the subsequent catalog readback confirmed **zero** new production scope constraints.
- Baseline readback: 76 source findings, 9 active rules on 4 products, 0 representable pending candidates.
- Owner approval RPC digest: 4389ec93b583670c1f31af17af38c62c. Policy digest: 8e0f3e6f74db98e0b4d54fbd9f3e9bbf.
- Live application of this package and staging are separate from this initial dry-run record.
