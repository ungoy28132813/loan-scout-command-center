BEGIN;
DO $$ BEGIN
 IF has_table_privilege('authenticated','public.bureau_population_reviews','INSERT') OR has_table_privilege('authenticated','public.bureau_population_reviews','UPDATE') OR has_table_privilege('authenticated','public.bureau_population_reviews','DELETE')
 OR has_function_privilege('anon','public.bureau_population_evidence(uuid,text)','execute') OR has_function_privilege('anon','public.confirm_bureau_population(uuid,text,text)','execute')
 OR NOT has_function_privilege('authenticated','public.bureau_population_evidence(uuid,text)','execute') OR NOT has_function_privilege('authenticated','public.confirm_bureau_population(uuid,text,text)','execute')
 THEN RAISE EXCEPTION 'Unexpected population review privileges'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid='public.bureau_population_reviews'::regclass AND relrowsecurity) THEN RAISE EXCEPTION 'Population RLS missing'; END IF;
END $$;
ROLLBACK;
