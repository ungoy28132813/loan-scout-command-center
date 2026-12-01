-- Read-only structural reconciliation for unrecorded migrations 0048 through 0055.
-- Does not reconcile the managed journal or authorize a new migration.
-- Inspects only schema metadata and the public-source research seed, never applicant rows.
WITH expected_columns(table_name,column_name,type_name,required) AS (VALUES
 ('tradelines','ownership_status','text',false),
 ('tradelines','opened_on','date',false),
 ('tradelines','reported_on','date',false),
 ('tradelines','ownership_source_page','integer',false),
 ('tradelines','opened_source_page','integer',false),
 ('tradelines','reported_source_page','integer',false),
 ('tradeline_metadata_reviews','id','uuid',true),
 ('tradeline_metadata_reviews','report_id','uuid',true),
 ('tradeline_metadata_reviews','client_id','uuid',true),
 ('tradeline_metadata_reviews','report_date','date',true),
 ('tradeline_metadata_reviews','reviewed_by','uuid',true),
 ('tradeline_metadata_reviews','reviewed_at','timestamp with time zone',true),
 ('bureau_population_reviews','report_id','uuid',true),
 ('bureau_population_reviews','client_id','uuid',true),
 ('bureau_population_reviews','bureau','text',true),
 ('bureau_population_reviews','fingerprint','text',true),
 ('bureau_population_reviews','reviewed_by','uuid',true),
 ('bureau_population_reviews','reviewed_at','timestamp with time zone',true)
), expected_constraints(table_name,constraint_name) AS (VALUES
 ('tradelines','tradelines_metadata_dates_chk'),
 ('tradelines','tradelines_metadata_ownership_chk'),
 ('tradelines','tradelines_metadata_pages_chk'),
 ('tradeline_metadata_reviews','tradeline_metadata_reviews_pkey'),
 ('tradeline_metadata_reviews','tradeline_metadata_reviews_id_fkey'),
 ('tradeline_metadata_reviews','tradeline_metadata_reviews_report_id_fkey'),
 ('tradeline_metadata_reviews','tradeline_metadata_reviews_client_id_fkey'),
 ('tradeline_metadata_reviews','tradeline_metadata_reviews_reviewed_by_fkey'),
 ('bureau_population_reviews','bureau_population_reviews_pkey'),
 ('bureau_population_reviews','bureau_population_reviews_report_id_fkey'),
 ('bureau_population_reviews','bureau_population_reviews_client_id_fkey'),
 ('bureau_population_reviews','bureau_population_reviews_reviewed_by_fkey'),
 ('bureau_population_reviews','bureau_population_reviews_bureau_check'),
 ('bureau_population_reviews','bureau_population_reviews_fingerprint_check'),
 ('lender_rules','lender_rules_guarantee_scope_chk'),
 ('source_review_candidates','src_guarantee_scope_chk'),
 ('lender_rules','lender_rules_attested_util_scope_chk'),
 ('source_review_candidates','src_attested_util_scope_chk'),
 ('lender_rules','lender_rules_prosper_history_scope_chk'),
 ('source_review_candidates','src_prosper_history_scope_chk')
), expected_functions(signature,definer,authenticated_execute,search_path_value) AS (VALUES
 ('validate_client_extraction_payload(jsonb)',false,false,'search_path=public, pg_catalog'),
 ('import_client_extraction(uuid)',true,true,'search_path=public, pg_catalog'),
 ('auto_accept_client_submission()',true,false,'search_path=public, pg_catalog'),
 ('confirm_tradeline_metadata(uuid,jsonb)',true,true,'search_path=public, pg_catalog'),
 ('invalidate_tradeline_metadata_review()',true,false,'search_path=public, pg_catalog'),
 ('save_match_run_atomic(uuid,uuid,text,text,jsonb,jsonb)',false,true,'search_path=public, pg_catalog'),
 ('publish_snapshot_atomic(uuid,uuid)',false,true,'search_path=public, pg_catalog'),
 ('bureau_population_evidence(uuid,text)',false,true,'search_path=public, pg_catalog'),
 ('confirm_bureau_population(uuid,text,text)',true,true,'search_path=public, pg_catalog'),
 ('guard_application_links()',true,false,'search_path=public')
), expected_triggers(table_name,trigger_name,function_name,trigger_type) AS (VALUES
 ('tradeline_metadata_reviews','audit_tradeline_metadata_reviews','audit_trigger',29),
 ('bureau_population_reviews','audit_bureau_population_reviews','audit_trigger',29),
 ('tradelines','invalidate_tradeline_metadata_review','invalidate_tradeline_metadata_review',17),
 ('credit_reports','invalidate_report_metadata_review','invalidate_tradeline_metadata_review',17),
 ('applications','guard_application_links','guard_application_links',23)
), expected_review_tables(table_name,policy_name) AS (VALUES
 ('tradeline_metadata_reviews','assigned staff read independent metadata review'),
 ('bureau_population_reviews','staff read bureau population reviews')
), checks AS (
 SELECT 'column' AS category,e.table_name||'.'||e.column_name AS item, EXISTS (
   SELECT 1 FROM pg_attribute a
   WHERE a.attrelid=to_regclass('public.'||e.table_name)
     AND a.attname=e.column_name AND a.attnum>0 AND NOT a.attisdropped
     AND format_type(a.atttypid,a.atttypmod)=e.type_name AND a.attnotnull=e.required
 ) AS matches FROM expected_columns e
 UNION ALL
 SELECT 'constraint',e.table_name||'.'||e.constraint_name,EXISTS (
   SELECT 1 FROM pg_constraint c WHERE c.conrelid=to_regclass('public.'||e.table_name)
     AND c.conname=e.constraint_name AND c.convalidated
 ) FROM expected_constraints e
 UNION ALL
 SELECT 'function_access',e.signature,EXISTS (
   SELECT 1 FROM pg_proc p WHERE p.oid=to_regprocedure('public.'||e.signature)
     AND p.prosecdef=e.definer AND p.proconfig=ARRAY[e.search_path_value]
     AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
     AND has_function_privilege('authenticated',p.oid,'EXECUTE')=e.authenticated_execute
 ) FROM expected_functions e
 UNION ALL
 SELECT 'trigger',e.table_name||'.'||e.trigger_name,EXISTS (
   SELECT 1 FROM pg_trigger t WHERE t.tgrelid=to_regclass('public.'||e.table_name)
     AND t.tgname=e.trigger_name AND t.tgenabled='O' AND NOT t.tgisinternal
     AND t.tgtype=e.trigger_type AND t.tgfoid=to_regprocedure('public.'||e.function_name||'()')
 ) FROM expected_triggers e
 UNION ALL
 SELECT 'review_table_access',e.table_name,EXISTS (
   SELECT 1 FROM pg_class c WHERE c.oid=to_regclass('public.'||e.table_name)
     AND c.relrowsecurity AND NOT has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE')
     AND has_table_privilege('authenticated',c.oid,'SELECT')
     AND NOT has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE')
     AND (SELECT count(*) FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=e.table_name)=1
     AND EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname='public' AND p.tablename=e.table_name
       AND p.policyname=e.policy_name AND p.cmd='SELECT'
       AND p.roles=ARRAY['authenticated']::name[]
       AND p.qual='is_client_staff(auth.uid(), client_id)' AND p.with_check IS NULL)
 ) FROM expected_review_tables e
 UNION ALL
 SELECT 'view_access','tradelines_with_metadata_review',EXISTS (
   SELECT 1 FROM pg_class c WHERE c.oid=to_regclass('public.tradelines_with_metadata_review')
     AND c.relkind='v' AND 'security_invoker=true'=ANY(c.reloptions)
     AND NOT has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE')
     AND has_table_privilege('authenticated',c.oid,'SELECT')
     AND NOT has_table_privilege('authenticated',c.oid,'INSERT,UPDATE,DELETE')
 )
 UNION ALL
 SELECT 'index',i.index_name,EXISTS (
   SELECT 1 FROM pg_index x WHERE x.indexrelid=to_regclass('public.'||i.index_name)
     AND x.indrelid=to_regclass('public.tradeline_metadata_reviews')
     AND x.indisvalid AND x.indisready AND x.indnkeyatts=1
     AND pg_get_indexdef(x.indexrelid,1,true)=i.column_name
 ) FROM (VALUES ('tradeline_metadata_reviews_report_idx','report_id'),
                ('tradeline_metadata_reviews_client_idx','client_id')) i(index_name,column_name)
 UNION ALL
 SELECT 'source_seed','Prosper exact historical source identity',EXISTS (
   SELECT 1 FROM public.source_review_candidates s JOIN public.lender_products p ON p.id=s.product_id
   WHERE s.seed_key='prosper-2026-note-conditional-history'
     AND p.name='Prosper Personal Loan — Note Channel (individual borrower)'
     AND s.rule_key='prosper_note_history' AND s.threshold=1
     AND s.text_threshold='prosper_note_history_v2026_09'
     AND s.input_key='history_'||replace(s.product_id::text,'-','')
     AND s.application_mode='individual' AND s.requires_verified_facts AND s.representable
     AND s.source_url='https://www.sec.gov/Archives/edgar/data/1416265/000141626526000038/prospectus-september2026.htm'
     AND s.version_label='2026-09-02'
 )
 UNION ALL
 SELECT 'source_seed','Prosper historical effective date',EXISTS (
   SELECT 1 FROM public.source_review_candidates
   WHERE seed_key='prosper-2026-note-conditional-history' AND effective_date=DATE '2026-09-02'
 )
)
SELECT category,count(*) AS checked,count(*) FILTER (WHERE matches) AS matched,
       coalesce(array_agg(item ORDER BY item) FILTER (WHERE NOT matches),ARRAY[]::text[]) AS differences
FROM checks GROUP BY category ORDER BY category;
