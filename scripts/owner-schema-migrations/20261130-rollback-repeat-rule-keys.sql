-- Guarded rollback, only before any staged/active rule with the four new repeat keys exists.
-- Never delete reviewed records or fake migration history. Run as one SQL statement.
DO $rollback$
DECLARE
  new_keys constant text[] := ARRAY['amex_personal_repeat_wait', 'bestegg_open_loan_count', 'bestegg_repeat_standing', 'bestegg_checking_account'];
  original_rules constant text := 'CHECK ((rule_key = ANY (ARRAY[''min_score''::text, ''max_inquiries''::text, ''max_dti_pct''::text, ''min_open_tradelines''::text, ''min_months_since_bankruptcy''::text, ''max_utilization_pct''::text, ''min_months_in_business''::text, ''min_annual_revenue''::text, ''min_annual_income''::text, ''min_existing_product_months''::text, ''min_membership_months''::text, ''requires_direct_deposit''::text, ''max_late_payments''::text, ''max_delinquent_accounts''::text, ''max_collections''::text, ''max_chargeoffs''::text, ''min_banking_history_months''::text, ''min_average_monthly_deposits''::text, ''min_owner_share_pct''::text, ''allowed_states''::text, ''requires_personal_guarantee''::text, ''prosper_note_history''::text, ''sofi_personal_repeat_history''::text, ''sofi_personal_employment''::text, ''sofi_business_bank_account''::text, ''amex_personal_active_card''::text, ''amex_personal_offer''::text, ''amex_personal_combined_exposure''::text])))';
  original_sources constant text := 'CHECK (((rule_key IS NULL) OR (rule_key = ANY (ARRAY[''min_score''::text, ''max_inquiries''::text, ''max_dti_pct''::text, ''min_open_tradelines''::text, ''min_months_since_bankruptcy''::text, ''max_utilization_pct''::text, ''min_months_in_business''::text, ''min_annual_revenue''::text, ''min_annual_income''::text, ''min_existing_product_months''::text, ''min_membership_months''::text, ''requires_direct_deposit''::text, ''max_late_payments''::text, ''max_delinquent_accounts''::text, ''max_collections''::text, ''max_chargeoffs''::text, ''min_banking_history_months''::text, ''min_average_monthly_deposits''::text, ''min_owner_share_pct''::text, ''allowed_states''::text, ''requires_personal_guarantee''::text, ''prosper_note_history''::text, ''sofi_personal_repeat_history''::text, ''sofi_personal_employment''::text, ''sofi_business_bank_account''::text, ''amex_personal_active_card''::text, ''amex_personal_offer''::text, ''amex_personal_combined_exposure''::text]))))';
BEGIN
  PERFORM set_config('lock_timeout','5s',true);
  LOCK TABLE public.lender_rules, public.source_review_candidates IN ACCESS EXCLUSIVE MODE NOWAIT;
  IF md5(pg_get_functiondef('public.review_source_candidate(uuid,text)'::regprocedure)) <> '4389ec93b583670c1f31af17af38c62c'
    THEN RAISE EXCEPTION 'Approval procedure changed; stop'; END IF;
  IF EXISTS (SELECT 1 FROM public.lender_rules WHERE rule_key=ANY(new_keys))
    OR EXISTS (SELECT 1 FROM public.source_review_candidates WHERE rule_key=ANY(new_keys))
    THEN RAISE EXCEPTION 'New keys have recorded evidence or policies; do not delete history. Use a separately reviewed retirement/managed migration.'; END IF;
  IF (SELECT count(*) FROM pg_constraint WHERE convalidated AND ((conrelid='public.lender_rules'::regclass AND conname='lender_rules_repeat_20261130_chk') OR (conrelid='public.source_review_candidates'::regclass AND conname='src_repeat_20261130_chk')))<>2
    THEN RAISE EXCEPTION 'Migration not present or schema changed; stop'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(new_keys) k WHERE NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.lender_rules'::regclass AND conname='lender_rules_rule_key_check' AND strpos(pg_get_constraintdef(oid),k)>0) OR NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.source_review_candidates'::regclass AND conname='src_rule_key_chk' AND strpos(pg_get_constraintdef(oid),k)>0))
    THEN RAISE EXCEPTION 'Expected expanded allowlists not present; stop'; END IF;
  EXECUTE 'ALTER TABLE public.lender_rules DROP CONSTRAINT lender_rules_rule_key_check, ADD CONSTRAINT lender_rules_rule_key_check '||original_rules;
  EXECUTE 'ALTER TABLE public.source_review_candidates DROP CONSTRAINT src_rule_key_chk, ADD CONSTRAINT src_rule_key_chk '||original_sources;
  ALTER TABLE public.lender_rules DROP CONSTRAINT lender_rules_repeat_20261130_chk;
  ALTER TABLE public.source_review_candidates DROP CONSTRAINT src_repeat_20261130_chk;
  IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='public.lender_rules'::regclass AND conname='lender_rules_rule_key_check') IS DISTINCT FROM original_rules
    OR (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='public.source_review_candidates'::regclass AND conname='src_rule_key_chk') IS DISTINCT FROM original_sources
    THEN RAISE EXCEPTION 'Rollback did not restore exact original constraints'; END IF;
END
$rollback$;
