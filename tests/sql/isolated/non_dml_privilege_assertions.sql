-- Run after the exact candidate, in the synthetic database only.
DO $test$
DECLARE
  t record;
  r text;
  p text;
BEGIN
  FOR t IN SELECT c.oid,c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind='r' LOOP
    FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
      FOREACH p IN ARRAY ARRAY['TRUNCATE','TRIGGER','REFERENCES','MAINTAIN'] LOOP
        IF has_table_privilege(r,t.oid,p) THEN RAISE EXCEPTION 'Residual privilege % % %',r,t.relname,p; END IF;
        IF NOT has_table_privilege('service_role',t.oid,p) THEN RAISE EXCEPTION 'Service privilege lost'; END IF;
      END LOOP;
    END LOOP;
  END LOOP;
  IF NOT has_table_privilege('authenticated','public.synthetic_broad','SELECT')
    OR NOT has_table_privilege('authenticated','public.synthetic_broad','INSERT')
    OR NOT has_table_privilege('authenticated','public.synthetic_broad','UPDATE')
    OR NOT has_table_privilege('authenticated','public.synthetic_broad','DELETE')
    OR NOT has_column_privilege('authenticated','public.synthetic_restricted','note','UPDATE')
    OR has_column_privilege('authenticated','public.synthetic_restricted','id','UPDATE')
    OR has_table_privilege('anon','public.synthetic_restricted','SELECT')
    OR NOT has_table_privilege('anon','synthetic_other.untouched','TRUNCATE')
    OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='synthetic_trim' AND tgenabled='O')
    OR (SELECT count(*) FROM pg_policies WHERE tablename='synthetic_broad')<>4
    OR (SELECT count(*) FROM public.synthetic_broad)<>1
    OR (SELECT count(*) FROM public.synthetic_restricted)<>1
  THEN RAISE EXCEPTION 'DML, columns, other schema, policies, triggers or rows changed'; END IF;
END
$test$;

-- Confirm a permitted DML workflow and existing trigger continue to work.
SET ROLE authenticated;
INSERT INTO public.synthetic_broad VALUES (2,'  synthetic  ');
UPDATE public.synthetic_broad SET note='  edited  ' WHERE id=2;
DO $test$
BEGIN
  IF (SELECT note FROM public.synthetic_broad WHERE id=2) IS DISTINCT FROM 'edited' THEN
    RAISE EXCEPTION 'Permitted DML or existing trigger broken';
  END IF;
END
$test$;
DELETE FROM public.synthetic_broad WHERE id=2;
RESET ROLE;

-- New postgres-created tables must preserve ordinary defaults but lose non-DML privileges.
CREATE TABLE public.synthetic_future(id integer);
ALTER TABLE public.synthetic_future ENABLE ROW LEVEL SECURITY;
DO $test$
BEGIN
  IF has_table_privilege('anon','public.synthetic_future','TRUNCATE,TRIGGER,REFERENCES,MAINTAIN')
    OR has_table_privilege('authenticated','public.synthetic_future','TRUNCATE,TRIGGER,REFERENCES,MAINTAIN')
    OR NOT has_table_privilege('authenticated','public.synthetic_future','SELECT')
    OR NOT has_table_privilege('service_role','public.synthetic_future','TRUNCATE')
    OR NOT EXISTS (
      SELECT 1 FROM pg_default_acl d CROSS JOIN LATERAL aclexplode(d.defaclacl) g
      WHERE d.defaclrole='supabase_admin'::regrole AND d.defaclnamespace='public'::regnamespace
        AND g.grantee='anon'::regrole AND g.privilege_type='TRUNCATE'
    )
  THEN RAISE EXCEPTION 'Unexpected future default privilege change'; END IF;
END
$test$;
