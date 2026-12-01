-- Read-only readiness report. Never changes the migration journal or production records.
WITH expected(created_at, tag) AS (VALUES
  (1794877871733::bigint, '0000_migration'),
  (1794877887771::bigint, '0001_migration'),
  (1794878572135::bigint, '0002_migration'),
  (1794879191950::bigint, '0003_secure_owner_bootstrap_and_hardening'),
  (1794879222442::bigint, '0004_allow_diagnostics_owner_decision'),
  (1794879237580::bigint, '0005_revoke_role_writes'),
  (1794879319060::bigint, '0006_require_client_consent_for_uploads'),
  (1794879633127::bigint, '0007_automated_extraction_evidence'),
  (1794880127620::bigint, '0008_lender_catalog_and_source_review'),
  (1794881256962::bigint, '0009_restrict_internal_trigger_functions'),
  (1794881614318::bigint, '0010_lock_source_review_table_grants'),
  (1794881744731::bigint, '0011_persist_profile_self_update_guard'),
  (1794881943134::bigint, '0012_client_extraction_submissions'),
  (1794882048563::bigint, '0013_harden_client_extraction_validation'),
  (1794882228722::bigint, '0014_require_typed_client_extraction_metadata'),
  (1794882975630::bigint, '0015_business_profiles_and_goal_scoping'),
  (1794883016268::bigint, '0016_business_verification_change_guard'),
  (1794883786349::bigint, '0017_harden_identity_consent_and_assignment_boundaries'),
  (1794883819035::bigint, '0018_atomic_employee_access_revocation'),
  (1794884037306::bigint, '0019_allow_confirmed_invitation_portal_link'),
  (1794884215480::bigint, '0020_fix_employee_revocation_operation_order'),
  (1794884554412::bigint, '0021_credit_ocr_and_verified_analysis'),
  (1794885192654::bigint, '0022_lender_product_research_workflow'),
  (1794885227916::bigint, '0023_expand_lender_product_taxonomy'),
  (1794885252712::bigint, '0024_expand_verified_lender_product_catalog'),
  (1794885454444::bigint, '0025_lock_product_research_table_grants'),
  (1794885466891::bigint, '0026_reconcile_lender_alias_product_seed'),
  (1794885799408::bigint, '0027_goal_rule_provenance_and_coverage'),
  (1794886030089::bigint, '0028_backfill_note_channel_application_scope'),
  (1794886091495::bigint, '0029_goal_question_definition_access'),
  (1794886323380::bigint, '0030_funding_strategy_scenarios'),
  (1794886343511::bigint, '0031_documented_product_term_research'),
  (1794886513005::bigint, '0032_strategy_approval_provenance_guards'),
  (1794886862641::bigint, '0033_guided_application_outcome_evidence'),
  (1794886886179::bigint, '0034_sourced_application_guidance'),
  (1794887516561::bigint, '0035_application_guidance_url_guard'),
  (1794887669362::bigint, '0036_client_portal_task_evidence_and_pdf_export'),
  (1795206056787::bigint, '0037_bureau_pull_observations'),
  (1795207177486::bigint, '0038_auto_confirm_report_readings'),
  (1795207198841::bigint, '0039_auto_confirm_report_status'),
  (1795209847823::bigint, '0040_guard_publication_rereview_after_revocation'),
  (1795209964734::bigint, '0041_auto_confirmation_without_owner_impersonation'),
  (1795210213142::bigint, '0042_separate_auto_receipt_from_trusted_credit_evidence'),
  (1795212766433::bigint, '0043_local_ollama_advisory_queue'),
  (1795212831468::bigint, '0044_local_ai_job_limits_and_outcome_context'),
  (1795213096177::bigint, '0045_local_ai_explicit_least_privilege'),
  (1795215042009::bigint, '0046_benchmark_diagnostics_history'),
  (1795215503114::bigint, '0047_benchmark_diagnostics_least_privilege'),
  (1795960800000::bigint, '0048_align_lender_rule_constraints'),
  (1795960860000::bigint, '0049_preserve_unverified_account_metadata'),
  (1795960920000::bigint, '0050_independent_tradeline_metadata_review'),
  (1795960980000::bigint, '0051_total_account_population_evidence'),
  (1795961040000::bigint, '0052_atomic_match_and_publication'),
  (1795961100000::bigint, '0053_bureau_population_attestation'),
  (1795961100001::bigint, '0054_prosper_conditional_history'),
  (1795961220000::bigint, '0055_exact_application_goal_links')
), journal_state AS (
  SELECT e.tag, e.created_at, count(m.id) AS recorded
  FROM expected e
  LEFT JOIN drizzle.__drizzle_migrations m USING(created_at)
  GROUP BY e.tag,e.created_at
), constraint_state AS (
  SELECT c.conname, c.convalidated, md5(pg_get_constraintdef(c.oid)) AS definition_md5
  FROM pg_constraint c
  WHERE c.conrelid IN ('public.lender_rules'::regclass,'public.source_review_candidates'::regclass)
    AND c.conname IN (
      'lender_rules_rule_key_check','src_rule_key_chk',
      'lender_rules_guarantee_scope_chk','src_guarantee_scope_chk',
      'lender_rules_attested_util_scope_chk','src_attested_util_scope_chk',
      'lender_rules_prosper_history_scope_chk','src_prosper_history_scope_chk',
      'lender_rules_scoped_20261130_chk','src_scoped_20261130_chk',
      'lender_rules_repeat_20261130_chk','src_repeat_20261130_chk'
    )
)
SELECT jsonb_build_object(
  'expected_journal_entries',(SELECT count(*) FROM expected),
  'exact_timestamp_matches',(SELECT count(*) FROM journal_state WHERE recorded=1),
  'missing_or_duplicate_journal_entries',coalesce(
    (SELECT jsonb_agg(jsonb_build_object('tag',tag,'recorded',recorded) ORDER BY created_at)
     FROM journal_state WHERE recorded<>1),'[]'::jsonb),
  'unexpected_journal_rows',(SELECT count(*) FROM drizzle.__drizzle_migrations m
    WHERE NOT EXISTS(SELECT 1 FROM expected e WHERE e.created_at=m.created_at)),
  'validated_scope_constraints',(SELECT count(*) FROM constraint_state WHERE convalidated),
  'scope_constraint_fingerprints',(SELECT jsonb_object_agg(conname,definition_md5) FROM constraint_state),
  'owner_review_rpc_hash',md5(pg_get_functiondef('public.review_source_candidate(uuid,text)'::regprocedure)),
  'rls_enabled',(SELECT bool_and(relrowsecurity) FROM pg_class WHERE oid IN
    ('public.lender_rules'::regclass,'public.source_review_candidates'::regclass)),
  'active_rules',(SELECT count(*) FROM public.lender_rules WHERE approval_status='active'),
  'request_candidate_rows',(SELECT count(*) FROM public.source_review_candidates
    WHERE seed_key='amex_personal_20261023_min_request-engine-v1'),
  'journal_ready',(SELECT bool_and(recorded=1) FROM journal_state)
    AND NOT EXISTS(SELECT 1 FROM drizzle.__drizzle_migrations m
      WHERE NOT EXISTS(SELECT 1 FROM expected e WHERE e.created_at=m.created_at))
) AS readiness;
