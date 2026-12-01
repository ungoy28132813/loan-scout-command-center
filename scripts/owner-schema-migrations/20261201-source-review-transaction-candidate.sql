-- Managed migration candidate only; never execute directly against the live connector.
-- Preserves the two-argument owner RPC and all existing role checks and grants.
-- Run in an isolated synthetic database; journal reconciliation precedes production release.
DO $review_migration$
DECLARE
  baseline text;
  before_access jsonb;
  after_access jsonb;
BEGIN
  SELECT md5(pg_get_functiondef(p.oid)),
         jsonb_build_array(p.proowner,p.proacl,p.prosecdef,p.proconfig,p.provolatile,p.prorettype)
    INTO baseline,before_access
  FROM pg_proc p WHERE p.oid=to_regprocedure('public.review_source_candidate(uuid,text)');
  IF baseline IS DISTINCT FROM '4389ec93b583670c1f31af17af38c62c'
    OR has_function_privilege('anon','public.review_source_candidate(uuid,text)','EXECUTE')
    OR NOT has_function_privilege('authenticated','public.review_source_candidate(uuid,text)','EXECUTE')
  THEN RAISE EXCEPTION 'Existing source review function or grants differ from reviewed baseline'; END IF;
  EXECUTE $replacement$
CREATE OR REPLACE FUNCTION public.review_source_candidate(_id uuid, _decision text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c public.source_review_candidates; rid uuid;
begin
  if public.is_owner(auth.uid()) is distinct from true then raise exception 'Only the owner can review lender sources'; end if;
  select * into c from public.source_review_candidates where id = _id for update;
  if not found then raise exception 'Candidate not found'; end if;
  if c.review_status <> 'pending' then raise exception 'Candidate already reviewed'; end if;
  if _decision = 'approve_active' then
    if not c.representable then raise exception 'This criterion cannot be enforced safely by the engine; keep it as a source note'; end if;
    if c.evidence_status <> 'primary_source_pending_owner' then raise exception 'Secondary sources cannot become verified engine rules'; end if;
    -- Match the UI's UTC review window, evaluated inside the locked decision.
    if c.verified_on > (now() at time zone 'UTC')::date
      or c.stale_after_days <= 0
      or now() > (c.verified_on::timestamp at time zone 'UTC') + make_interval(days => c.stale_after_days)
      or (c.effective_date is not null and c.effective_date > (now() at time zone 'UTC')::date)
    then raise exception 'Source review is due or the requirement is not yet effective'; end if;
    if c.rule_key is null or nullif(btrim(c.criterion),'') is null
      or nullif(btrim(c.scope),'') is null or nullif(btrim(c.source_title),'') is null
      or c.source_url !~ '^https://[A-Za-z0-9.-]+(:[0-9]+)?([/?#][^[:space:]]*)?, rule_key, bureau, score_model, lookback_months, threshold, text_threshold, input_key, application_mode, requires_verified_facts, source_tier, source_title, source_url, verified_on, effective_date, stale_after_days, approval_status, version, proposed_by, approved_by, approved_at)
    values (c.product_id, c.rule_key, c.bureau, c.score_model, c.lookback_months, coalesce(c.threshold, 0), c.text_threshold, c.input_key, c.application_mode, c.requires_verified_facts, 'verified_primary', c.source_title || coalesce(' — ' || c.source_locator, ''), c.source_url, c.verified_on, c.effective_date, c.stale_after_days, 'active', 1, auth.uid(), auth.uid(), now())
    returning id into rid;
    update public.source_review_candidates set review_status = 'approved_active', reviewed_by = auth.uid(), reviewed_at = now(), resulting_rule_id = rid where id = _id;
  elsif _decision = 'keep_note' then
    update public.source_review_candidates set review_status = 'kept_as_note', reviewed_by = auth.uid(), reviewed_at = now() where id = _id;
  elsif _decision = 'reject' then
    update public.source_review_candidates set review_status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now() where id = _id;
  else raise exception 'Unknown decision'; end if;
  return rid;
end $function$
    then raise exception 'Exact rule, criterion, scope and credential-free HTTPS source required'; end if;
    -- Serialize decisions for the same product through this RPC.
    -- Never silently supersede or duplicate another active condition.
    perform pg_advisory_xact_lock(hashtextextended('loan-scout-source-review:'||c.product_id::text,0));
    if exists (
      select 1 from public.lender_rules r where r.product_id=c.product_id
        and r.approval_status='active' and r.rule_key=c.rule_key
        and r.bureau is not distinct from c.bureau
        and r.score_model is not distinct from c.score_model
        and r.lookback_months is not distinct from c.lookback_months
        and r.application_mode=c.application_mode
        and r.input_key is not distinct from c.input_key
    ) then raise exception 'An active requirement already exists in this scope; reconcile explicitly'; end if;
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
end $function$
$replacement$;
  SELECT jsonb_build_array(p.proowner,p.proacl,p.prosecdef,p.proconfig,p.provolatile,p.prorettype)
    INTO after_access FROM pg_proc p
    WHERE p.oid=to_regprocedure('public.review_source_candidate(uuid,text)');
  IF before_access IS DISTINCT FROM after_access
    OR has_function_privilege('anon','public.review_source_candidate(uuid,text)','EXECUTE')
    OR NOT has_function_privilege('authenticated','public.review_source_candidate(uuid,text)','EXECUTE')
  THEN RAISE EXCEPTION 'Source review authorization changed unexpectedly'; END IF;
END
$review_migration$;
