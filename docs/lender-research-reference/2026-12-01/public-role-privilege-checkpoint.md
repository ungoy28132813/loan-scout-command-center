# Public role privilege checkpoint (2026-12-01)

Read-only PostgreSQL metadata inspection found 45 public ordinary/partitioned tables, all with RLS enabled and owned by postgres.

| Effective privilege | anon | authenticated |
| --- | ---: | ---: |
| TRUNCATE | 35 | 35 |
| TRIGGER | 35 | 37 |
| REFERENCES | 35 | 37 |

RLS does not govern TRUNCATE. These privileges are not evidence that an anonymous HTTP caller can execute DDL or truncate a table; do not attempt any destructive exploit. The observed grants warrant review of least privilege and database connectivity. No applicant data was accessed or modified.

## Managed remediation

1. Reconcile the existing migration journal discrepancy before schema or ACL deployment.
2. Inventory direct, inherited and default grants, application dependencies and any legitimate non-DML role use.
3. On a disposable schema-only environment, test revoking unnecessary TRUNCATE, TRIGGER and REFERENCES for web roles, including the source-review tables. Preserve service and owner capabilities, RLS policies, normal permitted DML, and existing triggers.
4. Verify effective privileges rather than assuming that direct revocation removes inherited access. Check the owner/staff/client workflows with synthetic records, and confirm the migration does not remove application-required grants.
5. Release through the managed mechanism and rerun the read-only inventory. Do not issue production TRUNCATE or alter grants through the ad hoc SQL connector.

Reproducible read-only query: `scripts/owner-schema-migrations/20261201-public-role-privilege-audit.sql`.
