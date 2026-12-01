-- Isolated PostgreSQL 17 schema fixture. Never run on production.
-- Contains column definitions and CHECK constraints only, no production records.
-- auth.uid and is_owner intentionally return no authorization. The fixture is
-- not a complete application schema, does not implement actual role identity,
-- and does not test production RLS or a real owner's approval.
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT NULL::uuid $$;
CREATE FUNCTION public.is_owner(uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE TABLE public.lender_rules (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  product_id uuid NOT NULL,
  rule_key text NOT NULL,
  bureau text,
  score_model text,
  lookback_months integer,
  threshold numeric NOT NULL,
  source_tier text NOT NULL,
  source_title text NOT NULL,
  source_url text NOT NULL,
  verified_on date NOT NULL,
  effective_date date,
  stale_after_days integer DEFAULT 180 NOT NULL,
  approval_status text DEFAULT 'proposed'::text NOT NULL,
  version integer DEFAULT 1 NOT NULL,
  supersedes uuid,
  proposed_by uuid DEFAULT auth.uid(),
  approved_by uuid,
  approved_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  input_key text,
  text_threshold text,
  application_mode text DEFAULT 'any'::text NOT NULL,
  requires_verified_facts boolean DEFAULT false NOT NULL
);
ALTER TABLE public.lender_rules ADD CONSTRAINT lender_rules_application_chk
  CHECK ((application_mode = ANY (ARRAY['any'::text, 'individual'::text, 'joint'::text])));
ALTER TABLE public.lender_rules ADD CONSTRAINT lender_rules_approval_status_check
  CHECK ((approval_status = ANY (ARRAY['proposed'::text, 'active'::text, 'rejected'::text, 'retired'::text])));
ALTER TABLE public.lender_rules ADD CONSTRAINT lender_rules_attested_util_scope_chk
  CHECK (((rule_key <> 'max_utilization_pct'::text) OR (text_threshold IS DISTINCT FROM 'owned_open_revolving'::text) OR (requires_verified_facts AND (bureau IS NOT NULL) AND (bureau = ANY (ARRAY['transunion'::text, 'experian'::text, 'equifax'::text])) AND (source_tier = 'verified_primary'::text))));
ALTER TABLE public.lender_rules ADD CONSTRAINT lender_rules_bureau_check
  CHECK ((bureau = ANY (ARRAY['experian'::text, 'equifax'::text, 'transunion'::text, 'any'::text])));
ALTER TABLE public.lender_rules ADD CONSTRAINT lender_rules_guarantee_scope_chk
  CHECK (((rule_key <> 'requires_personal_guarantee'::text) OR ((input_key IS NOT NULL) AND (input_key = ('guarantee_'::text || replace((product_id)::text, '-'::text, ''::text))) AND requires_verified_facts AND (threshold IS NOT NULL) AND (threshold = (1)::numeric))));
ALTER TABLE public.lender_rules ADD CONSTRAINT lender_rules_input_key_chk
  CHECK (((input_key IS NULL) OR (input_key ~ '^[a-z][a-z0-9_]{1,119}$'::text)));
ALTER TABLE public.lender_rules ADD CONSTRAINT lender_rules_prosper_history_scope_chk
  CHECK (((rule_key <> 'prosper_note_history'::text) OR COALESCE(((text_threshold = 'prosper_note_history_v2026_09'::text) AND (input_key = ('history_'::text || replace((product_id)::text, '-'::text, ''::text))) AND (threshold = (1)::numeric) AND (application_mode = 'individual'::text) AND requires_verified_facts AND (source_url = 'https://www.sec.gov/Archives/edgar/data/1416265/000141626526000038/prospectus-september2026.htm'::text) AND (bureau IS NULL) AND (score_model IS NULL) AND (lookback_months IS NULL) AND (source_tier = 'verified_primary'::text)), false)));
ALTER TABLE public.lender_rules ADD CONSTRAINT lender_rules_repeat_20261130_chk
  CHECK (((rule_key IS NULL) OR (rule_key <> ALL (ARRAY['amex_personal_repeat_wait'::text, 'bestegg_open_loan_count'::text, 'bestegg_repeat_standing'::text, 'bestegg_checking_account'::text])) OR COALESCE(((application_mode = 'individual'::text) AND (requires_verified_facts IS TRUE) AND (bureau IS NULL) AND (score_model IS NULL) AND (lookback_months IS NULL) AND (source_tier = 'verified_primary'::text) AND
CASE rule_key
    WHEN 'amex_personal_repeat_wait'::text THEN ((product_id = '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid) AND (input_key = 'amex_personal_repeat_wait'::text) AND (text_threshold = 'amex_repeat_2026_10_23'::text) AND (threshold = (60)::numeric) AND (source_url = 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/'::text))
    WHEN 'bestegg_open_loan_count'::text THEN ((product_id = 'bd4f1265-001b-457a-b2e9-03838b7f0965'::uuid) AND (input_key = 'bestegg_open_loan_count'::text) AND (text_threshold = 'bestegg_repeat_2025_11_21'::text) AND (threshold = (2)::numeric) AND (source_url = 'https://support.bestegg.com/hc/en-us/articles/30054448901275-How-can-I-add-additional-funds-to-my-current-loan'::text))
    WHEN 'bestegg_repeat_standing'::text THEN ((product_id = 'bd4f1265-001b-457a-b2e9-03838b7f0965'::uuid) AND (input_key = 'bestegg_repeat_standing'::text) AND (text_threshold = 'bestegg_repeat_2025_11_21'::text) AND (threshold = (1)::numeric) AND (source_url = 'https://support.bestegg.com/hc/en-us/articles/30054448901275-How-can-I-add-additional-funds-to-my-current-loan'::text))
    WHEN 'bestegg_checking_account'::text THEN ((product_id = 'bd4f1265-001b-457a-b2e9-03838b7f0965'::uuid) AND (input_key = 'bestegg_checking_account'::text) AND (text_threshold = 'bestegg_apply_2025_12_04'::text) AND (threshold = (1)::numeric) AND (source_url = 'https://support.bestegg.com/hc/en-us/articles/360020629712-What-are-the-requirements-to-apply-for-a-loan'::text))
    ELSE false
END), false)));
ALTER TABLE public.lender_rules ADD CONSTRAINT lender_rules_rule_key_check
  CHECK ((rule_key = ANY (ARRAY['min_score'::text, 'max_inquiries'::text, 'max_dti_pct'::text, 'min_open_tradelines'::text, 'min_months_since_bankruptcy'::text, 'max_utilization_pct'::text, 'min_months_in_business'::text, 'min_annual_revenue'::text, 'min_annual_income'::text, 'min_existing_product_months'::text, 'min_membership_months'::text, 'requires_direct_deposit'::text, 'max_late_payments'::text, 'max_delinquent_accounts'::text, 'max_collections'::text, 'max_chargeoffs'::text, 'min_banking_history_months'::text, 'min_average_monthly_deposits'::text, 'min_owner_share_pct'::text, 'allowed_states'::text, 'requires_personal_guarantee'::text, 'prosper_note_history'::text, 'sofi_personal_repeat_history'::text, 'sofi_personal_employment'::text, 'sofi_business_bank_account'::text, 'amex_personal_active_card'::text, 'amex_personal_offer'::text, 'amex_personal_combined_exposure'::text, 'amex_personal_repeat_wait'::text, 'bestegg_open_loan_count'::text, 'bestegg_repeat_standing'::text, 'bestegg_checking_account'::text])));
ALTER TABLE public.lender_rules ADD CONSTRAINT lender_rules_scoped_20261130_chk
  CHECK (((rule_key IS NULL) OR (rule_key <> ALL (ARRAY['sofi_personal_repeat_history'::text, 'sofi_personal_employment'::text, 'sofi_business_bank_account'::text, 'amex_personal_active_card'::text, 'amex_personal_offer'::text, 'amex_personal_combined_exposure'::text])) OR COALESCE(((application_mode = 'individual'::text) AND (requires_verified_facts IS TRUE) AND (bureau IS NULL) AND (score_model IS NULL) AND (lookback_months IS NULL) AND (source_tier = 'verified_primary'::text) AND
CASE rule_key
    WHEN 'sofi_personal_repeat_history'::text THEN ((product_id = '88a93b69-7b1b-46bc-862d-0580079fe1f7'::uuid) AND (input_key = 'sofi_repeat_88a93b697b1b46bc862d0580079fe1f7'::text) AND (text_threshold = 'sofi_personal_2025_12'::text) AND (threshold = (3)::numeric) AND (source_url = 'https://www.sofi.com/eligibility-criteria/'::text))
    WHEN 'sofi_personal_employment'::text THEN ((product_id = '88a93b69-7b1b-46bc-862d-0580079fe1f7'::uuid) AND (input_key = 'sofi_employment_88a93b697b1b46bc862d0580079fe1f7'::text) AND (text_threshold = 'sofi_personal_2025_12'::text) AND (threshold = (90)::numeric) AND (source_url = 'https://www.sofi.com/eligibility-criteria/'::text))
    WHEN 'sofi_business_bank_account'::text THEN ((product_id = 'a4a67bc0-332e-4272-8688-30298ea040bb'::uuid) AND (input_key = 'sofi_bank_a4a67bc0332e4272868830298ea040bb'::text) AND (text_threshold = 'sofi_business_2026_06'::text) AND (threshold = (1)::numeric) AND (source_url = 'https://www.sofi.com/eligibility-criteria/'::text))
    WHEN 'amex_personal_active_card'::text THEN ((product_id = '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid) AND (input_key = 'amex_personal_active_card_29086b08f3dc48b9ba73d2cf28a8dc9b'::text) AND (text_threshold = 'amex_personal_2026_10_23'::text) AND (threshold = (1)::numeric) AND (source_url = 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/'::text))
    WHEN 'amex_personal_offer'::text THEN ((product_id = '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid) AND (input_key = 'amex_personal_offer_29086b08f3dc48b9ba73d2cf28a8dc9b'::text) AND (text_threshold = 'amex_personal_2026_10_23'::text) AND (threshold = (1)::numeric) AND (source_url = 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/'::text))
    WHEN 'amex_personal_combined_exposure'::text THEN ((product_id = '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid) AND (input_key = 'amex_personal_combined_exposure_29086b08f3dc48b9ba73d2cf28a8dc9b'::text) AND (text_threshold = 'amex_personal_2026_10_23'::text) AND (threshold = (2)::numeric) AND (source_url = 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/'::text))
    ELSE false
END), false)));
ALTER TABLE public.lender_rules ADD CONSTRAINT lender_rules_source_tier_check
  CHECK ((source_tier = ANY (ARRAY['verified_primary'::text, 'secondary_source'::text, 'observational'::text])));
ALTER TABLE public.lender_rules ADD CONSTRAINT lender_rules_text_threshold_chk
  CHECK (((text_threshold IS NULL) OR ((char_length(text_threshold) >= 1) AND (char_length(text_threshold) <= 200))));
ALTER TABLE public.lender_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY synthetic_read_lender_rules ON public.lender_rules FOR SELECT TO authenticated USING (false);
GRANT SELECT ON public.lender_rules TO authenticated;
CREATE TABLE public.source_review_candidates (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  product_id uuid NOT NULL,
  seed_key text NOT NULL,
  criterion text NOT NULL,
  scope text NOT NULL,
  rule_key text,
  bureau text,
  score_model text,
  lookback_months integer,
  threshold numeric,
  representable boolean DEFAULT false NOT NULL,
  not_enforced_reason text,
  source_title text NOT NULL,
  source_url text NOT NULL,
  source_locator text,
  verified_on date NOT NULL,
  evidence_status text DEFAULT 'primary_source_pending_owner'::text NOT NULL,
  review_status text DEFAULT 'pending'::text NOT NULL,
  reviewed_by uuid,
  reviewed_at timestamp with time zone,
  resulting_rule_id uuid,
  created_at timestamp with time zone DEFAULT now() NOT NULL,
  effective_date date,
  stale_after_days integer DEFAULT 180 NOT NULL,
  source_excerpt text,
  version_label text,
  input_key text,
  text_threshold text,
  application_mode text DEFAULT 'any'::text NOT NULL,
  requires_verified_facts boolean DEFAULT false NOT NULL
);
ALTER TABLE public.source_review_candidates ADD CONSTRAINT src_application_chk
  CHECK ((application_mode = ANY (ARRAY['any'::text, 'individual'::text, 'joint'::text])));
ALTER TABLE public.source_review_candidates ADD CONSTRAINT src_attested_util_scope_chk
  CHECK (((rule_key IS DISTINCT FROM 'max_utilization_pct'::text) OR (text_threshold IS DISTINCT FROM 'owned_open_revolving'::text) OR (NOT representable) OR (requires_verified_facts AND (bureau IS NOT NULL) AND (bureau = ANY (ARRAY['transunion'::text, 'experian'::text, 'equifax'::text])) AND (evidence_status = 'primary_source_pending_owner'::text))));
ALTER TABLE public.source_review_candidates ADD CONSTRAINT src_evidence_chk
  CHECK ((evidence_status = ANY (ARRAY['primary_source_pending_owner'::text, 'secondary_source_pending_owner'::text])));
ALTER TABLE public.source_review_candidates ADD CONSTRAINT src_guarantee_scope_chk
  CHECK (((rule_key IS DISTINCT FROM 'requires_personal_guarantee'::text) OR (NOT representable) OR ((input_key IS NOT NULL) AND (input_key = ('guarantee_'::text || replace((product_id)::text, '-'::text, ''::text))) AND requires_verified_facts AND (threshold IS NOT NULL) AND (threshold = (1)::numeric))));
ALTER TABLE public.source_review_candidates ADD CONSTRAINT src_input_key_chk
  CHECK (((input_key IS NULL) OR (input_key ~ '^[a-z][a-z0-9_]{1,119}$'::text)));
ALTER TABLE public.source_review_candidates ADD CONSTRAINT src_prosper_history_scope_chk
  CHECK (((rule_key IS DISTINCT FROM 'prosper_note_history'::text) OR COALESCE(((text_threshold = 'prosper_note_history_v2026_09'::text) AND (input_key = ('history_'::text || replace((product_id)::text, '-'::text, ''::text))) AND (threshold = (1)::numeric) AND (application_mode = 'individual'::text) AND requires_verified_facts AND (source_url = 'https://www.sec.gov/Archives/edgar/data/1416265/000141626526000038/prospectus-september2026.htm'::text) AND (bureau IS NULL) AND (score_model IS NULL) AND (lookback_months IS NULL) AND (evidence_status = 'primary_source_pending_owner'::text)), false)));
ALTER TABLE public.source_review_candidates ADD CONSTRAINT src_repeat_20261130_chk
  CHECK (((rule_key IS NULL) OR (rule_key <> ALL (ARRAY['amex_personal_repeat_wait'::text, 'bestegg_open_loan_count'::text, 'bestegg_repeat_standing'::text, 'bestegg_checking_account'::text])) OR COALESCE(((application_mode = 'individual'::text) AND (requires_verified_facts IS TRUE) AND (bureau IS NULL) AND (score_model IS NULL) AND (lookback_months IS NULL) AND (evidence_status = 'primary_source_pending_owner'::text) AND
CASE rule_key
    WHEN 'amex_personal_repeat_wait'::text THEN ((product_id = '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid) AND (input_key = 'amex_personal_repeat_wait'::text) AND (text_threshold = 'amex_repeat_2026_10_23'::text) AND (threshold = (60)::numeric) AND (source_url = 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/'::text))
    WHEN 'bestegg_open_loan_count'::text THEN ((product_id = 'bd4f1265-001b-457a-b2e9-03838b7f0965'::uuid) AND (input_key = 'bestegg_open_loan_count'::text) AND (text_threshold = 'bestegg_repeat_2025_11_21'::text) AND (threshold = (2)::numeric) AND (source_url = 'https://support.bestegg.com/hc/en-us/articles/30054448901275-How-can-I-add-additional-funds-to-my-current-loan'::text))
    WHEN 'bestegg_repeat_standing'::text THEN ((product_id = 'bd4f1265-001b-457a-b2e9-03838b7f0965'::uuid) AND (input_key = 'bestegg_repeat_standing'::text) AND (text_threshold = 'bestegg_repeat_2025_11_21'::text) AND (threshold = (1)::numeric) AND (source_url = 'https://support.bestegg.com/hc/en-us/articles/30054448901275-How-can-I-add-additional-funds-to-my-current-loan'::text))
    WHEN 'bestegg_checking_account'::text THEN ((product_id = 'bd4f1265-001b-457a-b2e9-03838b7f0965'::uuid) AND (input_key = 'bestegg_checking_account'::text) AND (text_threshold = 'bestegg_apply_2025_12_04'::text) AND (threshold = (1)::numeric) AND (source_url = 'https://support.bestegg.com/hc/en-us/articles/360020629712-What-are-the-requirements-to-apply-for-a-loan'::text))
    ELSE false
END), false)));
ALTER TABLE public.source_review_candidates ADD CONSTRAINT src_repr_chk
  CHECK (((NOT representable) OR ((rule_key IS NOT NULL) AND ((threshold IS NOT NULL) OR ((rule_key = 'allowed_states'::text) AND (text_threshold IS NOT NULL))))));
ALTER TABLE public.source_review_candidates ADD CONSTRAINT src_review_status_chk
  CHECK ((review_status = ANY (ARRAY['pending'::text, 'approved_active'::text, 'kept_as_note'::text, 'rejected'::text])));
ALTER TABLE public.source_review_candidates ADD CONSTRAINT src_rule_key_chk
  CHECK (((rule_key IS NULL) OR (rule_key = ANY (ARRAY['min_score'::text, 'max_inquiries'::text, 'max_dti_pct'::text, 'min_open_tradelines'::text, 'min_months_since_bankruptcy'::text, 'max_utilization_pct'::text, 'min_months_in_business'::text, 'min_annual_revenue'::text, 'min_annual_income'::text, 'min_existing_product_months'::text, 'min_membership_months'::text, 'requires_direct_deposit'::text, 'max_late_payments'::text, 'max_delinquent_accounts'::text, 'max_collections'::text, 'max_chargeoffs'::text, 'min_banking_history_months'::text, 'min_average_monthly_deposits'::text, 'min_owner_share_pct'::text, 'allowed_states'::text, 'requires_personal_guarantee'::text, 'prosper_note_history'::text, 'sofi_personal_repeat_history'::text, 'sofi_personal_employment'::text, 'sofi_business_bank_account'::text, 'amex_personal_active_card'::text, 'amex_personal_offer'::text, 'amex_personal_combined_exposure'::text, 'amex_personal_repeat_wait'::text, 'bestegg_open_loan_count'::text, 'bestegg_repeat_standing'::text, 'bestegg_checking_account'::text]))));
ALTER TABLE public.source_review_candidates ADD CONSTRAINT src_scoped_20261130_chk
  CHECK (((rule_key IS NULL) OR (rule_key <> ALL (ARRAY['sofi_personal_repeat_history'::text, 'sofi_personal_employment'::text, 'sofi_business_bank_account'::text, 'amex_personal_active_card'::text, 'amex_personal_offer'::text, 'amex_personal_combined_exposure'::text])) OR COALESCE(((application_mode = 'individual'::text) AND (requires_verified_facts IS TRUE) AND (bureau IS NULL) AND (score_model IS NULL) AND (lookback_months IS NULL) AND (evidence_status = 'primary_source_pending_owner'::text) AND
CASE rule_key
    WHEN 'sofi_personal_repeat_history'::text THEN ((product_id = '88a93b69-7b1b-46bc-862d-0580079fe1f7'::uuid) AND (input_key = 'sofi_repeat_88a93b697b1b46bc862d0580079fe1f7'::text) AND (text_threshold = 'sofi_personal_2025_12'::text) AND (threshold = (3)::numeric) AND (source_url = 'https://www.sofi.com/eligibility-criteria/'::text))
    WHEN 'sofi_personal_employment'::text THEN ((product_id = '88a93b69-7b1b-46bc-862d-0580079fe1f7'::uuid) AND (input_key = 'sofi_employment_88a93b697b1b46bc862d0580079fe1f7'::text) AND (text_threshold = 'sofi_personal_2025_12'::text) AND (threshold = (90)::numeric) AND (source_url = 'https://www.sofi.com/eligibility-criteria/'::text))
    WHEN 'sofi_business_bank_account'::text THEN ((product_id = 'a4a67bc0-332e-4272-8688-30298ea040bb'::uuid) AND (input_key = 'sofi_bank_a4a67bc0332e4272868830298ea040bb'::text) AND (text_threshold = 'sofi_business_2026_06'::text) AND (threshold = (1)::numeric) AND (source_url = 'https://www.sofi.com/eligibility-criteria/'::text))
    WHEN 'amex_personal_active_card'::text THEN ((product_id = '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid) AND (input_key = 'amex_personal_active_card_29086b08f3dc48b9ba73d2cf28a8dc9b'::text) AND (text_threshold = 'amex_personal_2026_10_23'::text) AND (threshold = (1)::numeric) AND (source_url = 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/'::text))
    WHEN 'amex_personal_offer'::text THEN ((product_id = '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid) AND (input_key = 'amex_personal_offer_29086b08f3dc48b9ba73d2cf28a8dc9b'::text) AND (text_threshold = 'amex_personal_2026_10_23'::text) AND (threshold = (1)::numeric) AND (source_url = 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/'::text))
    WHEN 'amex_personal_combined_exposure'::text THEN ((product_id = '29086b08-f3dc-48b9-ba73-d2cf28a8dc9b'::uuid) AND (input_key = 'amex_personal_combined_exposure_29086b08f3dc48b9ba73d2cf28a8dc9b'::text) AND (text_threshold = 'amex_personal_2026_10_23'::text) AND (threshold = (2)::numeric) AND (source_url = 'https://www.americanexpress.com/en-us/banking/personal-loans/terms-and-conditions/'::text))
    ELSE false
END), false)));
ALTER TABLE public.source_review_candidates ADD CONSTRAINT src_score_model_chk
  CHECK (((rule_key IS DISTINCT FROM 'min_score'::text) OR (NOT representable) OR ((score_model IS NOT NULL) AND (bureau IS NOT NULL))));
ALTER TABLE public.source_review_candidates ADD CONSTRAINT src_text_threshold_chk
  CHECK (((text_threshold IS NULL) OR ((char_length(text_threshold) >= 1) AND (char_length(text_threshold) <= 200))));
ALTER TABLE public.source_review_candidates ENABLE ROW LEVEL SECURITY;
CREATE POLICY synthetic_read_source_review_candidates ON public.source_review_candidates FOR SELECT TO authenticated USING (false);
GRANT SELECT ON public.source_review_candidates TO authenticated;

CREATE OR REPLACE FUNCTION public.review_source_candidate(_id uuid, _decision text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c public.source_review_candidates; rid uuid;
begin
  if not public.is_owner(auth.uid()) then raise exception 'Only the owner can review lender sources'; end if;
  select * into c from public.source_review_candidates where id = _id for update;
  if not found then raise exception 'Candidate not found'; end if;
  if c.review_status <> 'pending' then raise exception 'Candidate already reviewed'; end if;
  if _decision = 'approve_active' then
    if not c.representable then raise exception 'This criterion cannot be enforced safely by the engine; keep it as a source note'; end if;
    if c.evidence_status <> 'primary_source_pending_owner' then raise exception 'Secondary sources cannot become verified engine rules'; end if;
    insert into public.lender_rules (product_id, rule_key, bureau, score_model, lookback_months, threshold, text_threshold, input_key, application_mode, requires_verified_facts, source_tier, source_title, source_url, verified_on, effective_date, stale_after_days, approval_status, version, proposed_by, approved_by, approved_at)
    values (c.product_id, c.rule_key, c.bureau, c.score_model, c.lookback_months, coalesce(c.threshold, 0), c.text_threshold, c.input_key, c.application_mode, c.requires_verified_facts, 'verified_primary', c.source_title || coalesce(' — ' || c.source_locator, ''), c.source_url, c.verified_on, c.effective_date, c.stale_after_days, 'active', 1, auth.uid(), auth.uid(), now())
    returning id into rid;
    update public.source_review_candidates set review_status = 'approved_active', reviewed_by = auth.uid(), reviewed_at = now(), resulting_rule_id = rid where id = _id;
  elsif _decision = 'keep_note' then
    update public.source_review_candidates set review_status = 'kept_as_note', reviewed_by = auth.uid(), reviewed_at = now() where id = _id;
  elsif _decision = 'reject' then
    update public.source_review_candidates set review_status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now() where id = _id;
  else raise exception 'Unknown decision'; end if;
  return rid;
end $function$;
REVOKE ALL ON FUNCTION public.review_source_candidate(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.review_source_candidate(uuid,text) TO authenticated;
