-- Align active rule constraints with existing supported rules and product-scoped guarantee readiness.
-- Does not activate or modify any lender rules, owner-review permissions, or client records.
ALTER TABLE public.lender_rules DROP CONSTRAINT lender_rules_rule_key_check,
  ADD CONSTRAINT lender_rules_rule_key_check CHECK (rule_key IN ('min_score','max_inquiries','max_dti_pct','min_open_tradelines','min_months_since_bankruptcy','max_utilization_pct','min_months_in_business','min_annual_revenue','min_annual_income','min_existing_product_months','min_membership_months','requires_direct_deposit','max_late_payments','max_delinquent_accounts','max_collections','max_chargeoffs','min_banking_history_months','min_average_monthly_deposits','min_owner_share_pct','allowed_states','requires_personal_guarantee')),
  ADD CONSTRAINT lender_rules_guarantee_scope_chk CHECK (
    rule_key <> 'requires_personal_guarantee' OR
    (input_key IS NOT NULL AND input_key = 'guarantee_' || replace(product_id::text, '-', '') AND requires_verified_facts AND threshold IS NOT NULL AND threshold = 1)
  );
ALTER TABLE public.source_review_candidates DROP CONSTRAINT src_rule_key_chk,
  ADD CONSTRAINT src_rule_key_chk CHECK (rule_key IS NULL OR rule_key IN ('min_score','max_inquiries','max_dti_pct','min_open_tradelines','min_months_since_bankruptcy','max_utilization_pct','min_months_in_business','min_annual_revenue','min_annual_income','min_existing_product_months','min_membership_months','requires_direct_deposit','max_late_payments','max_delinquent_accounts','max_collections','max_chargeoffs','min_banking_history_months','min_average_monthly_deposits','min_owner_share_pct','allowed_states','requires_personal_guarantee')),
  ADD CONSTRAINT src_guarantee_scope_chk CHECK (
    rule_key IS DISTINCT FROM 'requires_personal_guarantee' OR NOT representable OR
    (input_key IS NOT NULL AND input_key = 'guarantee_' || replace(product_id::text, '-', '') AND requires_verified_facts AND threshold IS NOT NULL AND threshold = 1)
  );
