-- Run against a synthetic isolated database after applying 0048. No persisted rows.
BEGIN;
CREATE TEMP TABLE audit_lender_rules (LIKE public.lender_rules INCLUDING CONSTRAINTS) ON COMMIT DROP;
CREATE TEMP TABLE audit_source_candidates (LIKE public.source_review_candidates INCLUDING CONSTRAINTS) ON COMMIT DROP;
-- CHECK constraints only; inspect both allowlists and exact product-scope constraints.
DO $$
DECLARE keys text[] := ARRAY['min_score','max_inquiries','max_dti_pct','min_open_tradelines','min_months_since_bankruptcy','max_utilization_pct','min_months_in_business','min_annual_revenue','min_annual_income','min_existing_product_months','min_membership_months','requires_direct_deposit','max_late_payments','max_delinquent_accounts','max_collections','max_chargeoffs','min_banking_history_months','min_average_monthly_deposits','min_owner_share_pct','allowed_states','requires_personal_guarantee'];
k text; active_expr text; candidate_expr text; guarantee_expr text; candidate_guarantee_expr text;
ok boolean;
BEGIN
 SELECT pg_get_expr(conbin,conrelid) INTO active_expr FROM pg_constraint WHERE conrelid='pg_temp.audit_lender_rules'::regclass AND conname='lender_rules_rule_key_check';
 SELECT pg_get_expr(conbin,conrelid) INTO candidate_expr FROM pg_constraint WHERE conrelid='pg_temp.audit_source_candidates'::regclass AND conname='src_rule_key_chk';
 SELECT pg_get_expr(conbin,conrelid) INTO guarantee_expr FROM pg_constraint WHERE conrelid='pg_temp.audit_lender_rules'::regclass AND conname='lender_rules_guarantee_scope_chk';
 SELECT pg_get_expr(conbin,conrelid) INTO candidate_guarantee_expr FROM pg_constraint WHERE conrelid='pg_temp.audit_source_candidates'::regclass AND conname='src_guarantee_scope_chk';
 IF active_expr IS NULL OR candidate_expr IS NULL OR guarantee_expr IS NULL OR candidate_guarantee_expr IS NULL THEN RAISE EXCEPTION 'Missing expected constraints'; END IF;
 FOREACH k IN ARRAY keys LOOP
   EXECUTE 'SELECT ('||active_expr||') FROM (SELECT $1::text AS rule_key) t' INTO ok USING k;
   IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Blocked active rule %', k; END IF;
   EXECUTE 'SELECT ('||candidate_expr||') FROM (SELECT $1::text AS rule_key) t' INTO ok USING k;
   IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Blocked candidate rule %', k; END IF;
 END LOOP;
 EXECUTE 'SELECT ('||active_expr||') FROM (SELECT ''unsupported_demo''::text AS rule_key) t' INTO ok;
 IF ok IS DISTINCT FROM false THEN RAISE EXCEPTION 'Unsupported rule allowed'; END IF;
 EXECUTE 'SELECT ('||guarantee_expr||') FROM (SELECT ''requires_personal_guarantee''::text AS rule_key, ''guarantee_00000000000040008000000000000001''::text AS input_key, ''00000000-0000-4000-8000-000000000001''::uuid AS product_id, true AS requires_verified_facts, 1::numeric AS threshold) t' INTO ok;
 IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Valid scoped guarantee blocked'; END IF;
 EXECUTE 'SELECT ('||guarantee_expr||') FROM (SELECT ''requires_personal_guarantee''::text AS rule_key, ''guarantee_other''::text AS input_key, ''00000000-0000-4000-8000-000000000001''::uuid AS product_id, true AS requires_verified_facts, 1::numeric AS threshold) t' INTO ok;
 IF ok IS DISTINCT FROM false THEN RAISE EXCEPTION 'Cross-product guarantee allowed'; END IF;
END $$;
ROLLBACK;
