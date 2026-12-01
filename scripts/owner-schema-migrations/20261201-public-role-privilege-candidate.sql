-- Managed migration candidate only. Do not run against production via ad hoc SQL.
-- PostgreSQL 17+, reviewed schema owned by postgres. Test in an isolated database first.
-- This is deliberately outside the managed Drizzle journal.
-- Future tables created by supabase_admin require a separate platform-managed change.
DO $acl$
DECLARE
  t record;
  role_name text;
  permission text;
  before_state jsonb;
  after_state jsonb;
  before_defaults jsonb;
  after_defaults jsonb;
  role_oids oid[];
BEGIN
  IF current_user <> 'postgres' OR current_setting('server_version_num')::integer < 170000 THEN
    RAISE EXCEPTION 'Expected postgres migration owner and PostgreSQL 17+';
  END IF;
  SELECT array_agg(oid ORDER BY oid) INTO role_oids FROM pg_roles
    WHERE rolname IN ('anon','authenticated');
  IF coalesce(cardinality(role_oids),0) <> 2 THEN RAISE EXCEPTION 'Web roles missing'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p')
  ) THEN RAISE EXCEPTION 'No reviewed public tables'; END IF;
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p')
      AND (NOT c.relrowsecurity OR pg_get_userbyid(c.relowner)<>'postgres')
  ) THEN RAISE EXCEPTION 'Table ownership or row security differs from reviewed baseline'; END IF;
  IF EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    JOIN pg_attribute a ON a.attrelid=c.oid
    CROSS JOIN LATERAL aclexplode(a.attacl) g
    WHERE n.nspname='public' AND c.relkind IN ('r','p') AND g.privilege_type='REFERENCES'
      AND (g.grantee=0 OR g.grantee=ANY(role_oids))
  ) THEN RAISE EXCEPTION 'Unexpected column-level REFERENCES grant; review separately'; END IF;

  -- Snapshot all other direct grants and security metadata, without selecting application data.
  SELECT jsonb_build_object(
    'tables', (SELECT jsonb_agg(jsonb_build_array(c.oid,c.relowner,c.relrowsecurity,c.relforcerowsecurity) ORDER BY c.oid)
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('r','p')),
    'grants', (SELECT jsonb_agg(jsonb_build_array(c.oid,g.grantor,g.grantee,g.privilege_type,g.is_grantable)
        ORDER BY c.oid,g.grantor,g.grantee,g.privilege_type,g.is_grantable)
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) g
      WHERE n.nspname='public' AND c.relkind IN ('r','p')
        AND NOT (g.grantee=ANY(role_oids) AND g.privilege_type IN ('TRUNCATE','TRIGGER','REFERENCES','MAINTAIN'))),
    'columns', (SELECT jsonb_agg(jsonb_build_array(a.attrelid,a.attnum,a.attacl) ORDER BY a.attrelid,a.attnum)
      FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('r','p') AND a.attacl IS NOT NULL),
    'policies', (SELECT jsonb_agg(to_jsonb(p) ORDER BY tablename,policyname) FROM pg_policies p WHERE schemaname='public'),
    'triggers', (SELECT jsonb_agg(jsonb_build_array(trig.tgrelid,trig.tgname,trig.tgenabled,pg_get_triggerdef(trig.oid)) ORDER BY trig.tgrelid,trig.tgname)
      FROM pg_trigger trig JOIN pg_class c ON c.oid=trig.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND NOT trig.tgisinternal)
  ) INTO before_state;
  SELECT jsonb_agg(jsonb_build_array(d.defaclrole,d.defaclnamespace,g.grantor,g.grantee,g.privilege_type,g.is_grantable)
    ORDER BY d.defaclrole,d.defaclnamespace,g.grantor,g.grantee,g.privilege_type,g.is_grantable)
  INTO before_defaults
  FROM pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) g
  WHERE d.defaclobjtype='r' AND NOT (
    d.defaclrole='postgres'::regrole AND d.defaclnamespace='public'::regnamespace
    AND g.grantee=ANY(role_oids) AND g.privilege_type IN ('TRUNCATE','TRIGGER','REFERENCES','MAINTAIN')
  );

  PERFORM set_config('lock_timeout','5s',true);
  FOR t IN SELECT c.oid,c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p') ORDER BY c.relname
  LOOP
    EXECUTE format('REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN ON TABLE public.%I FROM anon, authenticated RESTRICT',t.relname);
    FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
      FOREACH permission IN ARRAY ARRAY['TRUNCATE','TRIGGER','REFERENCES','MAINTAIN'] LOOP
        IF has_table_privilege(role_name,t.oid,permission) THEN
          RAISE EXCEPTION 'Residual inherited or public privilege: % % %',role_name,t.relname,permission;
        END IF;
      END LOOP;
      IF has_any_column_privilege(role_name,t.oid,'REFERENCES') THEN
        RAISE EXCEPTION 'Residual column REFERENCES: % %',role_name,t.relname;
      END IF;
    END LOOP;
  END LOOP;
  ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN ON TABLES FROM anon, authenticated RESTRICT;

  -- Any global grants would be additive; the candidate must not claim future safety in that case.
  IF EXISTS (
    SELECT 1 FROM pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) g
    WHERE d.defaclobjtype='r' AND d.defaclrole='postgres'::regrole
      AND d.defaclnamespace IN (0,'public'::regnamespace::oid)
      AND g.privilege_type IN ('TRUNCATE','TRIGGER','REFERENCES','MAINTAIN')
      AND (g.grantee=0 OR g.grantee=ANY(role_oids) OR EXISTS (
        SELECT 1 FROM pg_roles r WHERE r.oid=ANY(role_oids) AND g.grantee<>0
          AND pg_has_role(r.oid,g.grantee,'USAGE')
      ))
  ) THEN RAISE EXCEPTION 'Residual postgres default privilege; review global or inherited grants'; END IF;

  SELECT jsonb_build_object(
    'tables', (SELECT jsonb_agg(jsonb_build_array(c.oid,c.relowner,c.relrowsecurity,c.relforcerowsecurity) ORDER BY c.oid)
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('r','p')),
    'grants', (SELECT jsonb_agg(jsonb_build_array(c.oid,g.grantor,g.grantee,g.privilege_type,g.is_grantable)
        ORDER BY c.oid,g.grantor,g.grantee,g.privilege_type,g.is_grantable)
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) g
      WHERE n.nspname='public' AND c.relkind IN ('r','p')
        AND NOT (g.grantee=ANY(role_oids) AND g.privilege_type IN ('TRUNCATE','TRIGGER','REFERENCES','MAINTAIN'))),
    'columns', (SELECT jsonb_agg(jsonb_build_array(a.attrelid,a.attnum,a.attacl) ORDER BY a.attrelid,a.attnum)
      FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('r','p') AND a.attacl IS NOT NULL),
    'policies', (SELECT jsonb_agg(to_jsonb(p) ORDER BY tablename,policyname) FROM pg_policies p WHERE schemaname='public'),
    'triggers', (SELECT jsonb_agg(jsonb_build_array(trig.tgrelid,trig.tgname,trig.tgenabled,pg_get_triggerdef(trig.oid)) ORDER BY trig.tgrelid,trig.tgname)
      FROM pg_trigger trig JOIN pg_class c ON c.oid=trig.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND NOT trig.tgisinternal)
  ) INTO after_state;
  SELECT jsonb_agg(jsonb_build_array(d.defaclrole,d.defaclnamespace,g.grantor,g.grantee,g.privilege_type,g.is_grantable)
    ORDER BY d.defaclrole,d.defaclnamespace,g.grantor,g.grantee,g.privilege_type,g.is_grantable)
  INTO after_defaults
  FROM pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) g
  WHERE d.defaclobjtype='r' AND NOT (
    d.defaclrole='postgres'::regrole AND d.defaclnamespace='public'::regnamespace
    AND g.grantee=ANY(role_oids) AND g.privilege_type IN ('TRUNCATE','TRIGGER','REFERENCES','MAINTAIN')
  );

  IF before_state IS DISTINCT FROM after_state OR before_defaults IS DISTINCT FROM after_defaults THEN
    RAISE EXCEPTION 'Non-target grants or security metadata changed; transaction aborted';
  END IF;
  RAISE NOTICE 'Existing public table web-role non-DML grants removed; postgres public defaults hardened; other grants and security metadata preserved';
END
$acl$;
