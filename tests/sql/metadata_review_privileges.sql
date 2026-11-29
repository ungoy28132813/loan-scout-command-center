-- Safe rollback test for live schema: no existing user impersonation, no real client rows.
BEGIN;
DO $$
DECLARE rejected boolean:=false;
BEGIN
 IF has_table_privilege('authenticated','public.tradeline_metadata_reviews','INSERT')
 OR has_table_privilege('authenticated','public.tradeline_metadata_reviews','UPDATE')
 OR has_table_privilege('authenticated','public.tradeline_metadata_reviews','DELETE')
 OR has_table_privilege('anon','public.tradeline_metadata_reviews','SELECT')
 OR has_table_privilege('anon','public.tradelines_with_metadata_review','SELECT')
 OR has_function_privilege('anon','public.confirm_tradeline_metadata(uuid,jsonb)','execute')
 OR has_function_privilege('authenticated','public.invalidate_tradeline_metadata_review()','execute')
 THEN RAISE EXCEPTION 'Unexpected metadata privilege'; END IF;
 IF NOT has_table_privilege('authenticated','public.tradelines_with_metadata_review','SELECT')
 OR NOT has_function_privilege('authenticated','public.confirm_tradeline_metadata(uuid,jsonb)','execute')
 OR NOT EXISTS(SELECT 1 FROM pg_class WHERE oid='public.tradelines_with_metadata_review'::regclass AND reloptions @> ARRAY['security_invoker=true'])
 THEN RAISE EXCEPTION 'Missing safe view or RPC'; END IF;
 BEGIN
  PERFORM public.confirm_tradeline_metadata('05000000-0000-4000-8000-000000000099','{}'::jsonb);
 EXCEPTION WHEN OTHERS THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Nonexistent account confirmation succeeded'; END IF;
 IF (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgname IN ('invalidate_tradeline_metadata_review','invalidate_report_metadata_review')) <> 2 THEN
  RAISE EXCEPTION 'Review invalidation triggers missing';
 END IF;
END $$;
ROLLBACK;
