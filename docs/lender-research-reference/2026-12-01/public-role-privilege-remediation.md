# Non-DML privilege migration candidate, December 1, 2026

Observed current state: 45 public ordinary/partitioned tables, all RLS enabled and owned by postgres. Anonymous/authenticated have direct grants of TRUNCATE on 35/35 tables, TRIGGER on 35/37, REFERENCES on 35/37 and MAINTAIN on 35/37. The two web roles have no role-membership entries, login, superuser, BYPASSRLS or schema CREATE privilege. All observed direct non-DML grants were granted by postgres; none was grantable. Existing column ACLs on profiles and local_ai_workers contain only authenticated UPDATE or SELECT, not REFERENCES.

Both postgres and supabase_admin have per-schema default grants of these four privileges on future tables in public. The SQL connector runs as postgres, not as supabase_admin. The candidate changes only postgres-owned table ACLs and postgres's public table defaults. It deliberately does not change platform-owned role defaults; those require separate platform-managed remediation.

## Exact candidate
- scripts/owner-schema-migrations/20261201-public-role-privilege-candidate.sql
- Revokes four non-DML privileges for anon and authenticated, checks effective privileges including inherited access, preserves other table grants, column grants, RLS, policies, triggers and non-target default ACLs.
- Rejects unexpected column REFERENCES grants, role/ownership drift and inherited/global residual grants. Single DO statement is atomic on failure.
- Synthetic PostgreSQL 17 CI fixture checks idempotence, normal authenticated DML, existing trigger behavior, future table defaults, untouched other schema, service privileges, and rollback when inherited privilege remains.
- No credentials or production data used for CI. The fixture is not a complete replica of production role policies or schema.

Release remains gated by the eight missing Drizzle journal entries, a current preflight, and the platform-managed migration path. This candidate is intentionally outside the managed journal and has not been applied to production.
