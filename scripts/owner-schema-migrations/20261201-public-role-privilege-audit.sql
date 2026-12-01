-- Read-only privilege inventory. No applicant records, no role switching, no DDL.
-- Run before and after any separately approved managed ACL migration.
WITH inventory AS (
 SELECT c.oid, c.relname, c.relrowsecurity, pg_get_userbyid(c.relowner) AS owner_role
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relkind IN ('r','p')
), privileges AS (
 SELECT i.relname AS table_name, i.relrowsecurity AS rls_enabled, i.owner_role,
        r.role_name, p.privilege_name,
        has_table_privilege(r.role_name,i.oid,p.privilege_name) AS granted
 FROM inventory i
 CROSS JOIN (VALUES ('anon'),('authenticated')) r(role_name)
 CROSS JOIN (VALUES ('TRUNCATE'),('TRIGGER'),('REFERENCES')) p(privilege_name)
)
SELECT role_name, privilege_name,
       count(*) AS inspected_tables,
       count(*) FILTER (WHERE granted) AS granted_tables,
       array_agg(table_name ORDER BY table_name) FILTER (WHERE granted) AS granted_table_names,
       bool_and(rls_enabled) AS all_rls_enabled
FROM privileges
GROUP BY role_name,privilege_name ORDER BY role_name,privilege_name;
