# Managed migration reconciliation checkpoint, December 1, 2026

## Confirmed live state

The repository Drizzle journal contains 56 entries. The live `drizzle.__drizzle_migrations` table contains 48 rows, with all 48 timestamps matching exactly and no unexpected timestamps. Entries 0048 through 0055 are not recorded. This is a **journal reconciliation problem, not proof those migrations are absent**.

Read-only inspection confirmed all 12 current scoped rule/allowlist constraints are validated; the established owner-review RPC hash matches the previous audited value. RLS is enabled on both rule/source tables. The current live schema has 28 active rules and no candidate for the new Amex request evaluator.

| Unrecorded migration | Observed schema evidence |
|---|---|
| 0048 | Both guarantee-scope constraints are validated. Later allowlists supersede this migration's original list. |
| 0049 | Metadata ownership and page constraints exist; import and auto-accept function bodies exactly match the repository. Validator superseded by 0051. |
| 0050 | Review table has RLS, authenticated SELECT and security-invoker view; confirm/invalidate function bodies match. |
| 0051 | Validator function body exactly matches. |
| 0052 | Atomic save/publish function bodies exactly match and both are security-invoker. |
| 0053 | Population review table has RLS; both scoped constraints validated; evidence and confirmation function bodies match. |
| 0054 | Both Prosper history scope constraints validated; later 32-key allowlists include the Prosper key. |
| 0055 | Application-link guard function body exactly matches. |

Ten current SQL function bodies were compared byte-for-byte against the repository (the earlier validator definition in 0049 was superseded). This is partial reconciliation evidence, not a claim that every historical DDL/data operation, grant, index or trigger has been reconciled. Do not replay non-idempotent migrations or manually populate the migration journal.

## New Amex minimum request

Engine PR #79 passed CI, merged and synchronized. The exact dated source record remains a note, not an activated criterion. Its requested principal must be at least $3,500; the evaluator requires verified individual goal-specific evidence and cannot reuse a verified amount for different hypothetical requests.

- `scripts/owner-schema-migrations/20261201-amex-request-preflight.sql`: read-only report, executed against live database; journal_ready=false.
- `scripts/owner-schema-migrations/20261201-amex-request-dry-run.sql`: 37 synthetic assertions proposed for an isolated schema-only PostgreSQL environment. No direct production apply path. Static repository test ensures exact old 32 keys plus one new key, scopes, and journal/security boundaries.
- No live DDL, journal writes, candidate staging, source activation or private applicant data used.

## Required release order

1. Reconcile the eight missing entries through the official managed migration mechanism, including object definitions, triggers, grants, constraints and any data backfills. Obtain a clean schema-only test environment.
2. Rerun the exact preflight. It must show 56 unique timestamp matches and no unexpected journal entries, plus current validated scope constraints and owner RPC.
3. Run the isolated SQL package; verify every asserted rejection and legacy compatibility. Do not infer execution from static CI.
4. Introduce the new scope constraints before expanding the two allowlists in an official managed migration. Preserve all older restrictions. Do not activate any rule in that migration.
5. Use the existing review workflow to stage the exact retained candidate after current source verification and deployed-engine confirmation. Existing source note is retained unchanged.
6. Test authenticated questionnaire and scoped evaluation with synthetic inputs; owner review remains authoritative.

This checkpoint records structural evidence only, no client identifiers or private report information.
