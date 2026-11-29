-- Supplemental unverified SmartCredit metadata. Never used as an automatic underwriting fact.
ALTER TABLE public.tradelines
  ADD COLUMN ownership_status text,
  ADD COLUMN opened_on date,
  ADD COLUMN reported_on date,
  ADD COLUMN ownership_source_page integer,
  ADD COLUMN opened_source_page integer,
  ADD COLUMN reported_source_page integer,
  ADD CONSTRAINT tradelines_metadata_ownership_chk CHECK (ownership_status IS NULL OR ownership_status IN ('individual','joint','authorized_user','terminated')),
  ADD CONSTRAINT tradelines_metadata_pages_chk CHECK (
    (ownership_status IS NULL) = (ownership_source_page IS NULL)
    AND (opened_on IS NULL) = (opened_source_page IS NULL)
    AND (reported_on IS NULL) = (reported_source_page IS NULL)
    AND (ownership_source_page IS NULL OR ownership_source_page BETWEEN 1 AND 80)
    AND (opened_source_page IS NULL OR opened_source_page BETWEEN 1 AND 80)
    AND (reported_source_page IS NULL OR reported_source_page BETWEEN 1 AND 80)),
  ADD CONSTRAINT tradelines_metadata_dates_chk CHECK (
    (opened_on IS NULL OR opened_on BETWEEN DATE '1990-01-01' AND DATE '2100-12-31')
    AND (reported_on IS NULL OR reported_on BETWEEN DATE '1990-01-01' AND DATE '2100-12-31')
    AND (opened_on IS NULL OR reported_on IS NULL OR opened_on <= reported_on));
COMMENT ON COLUMN public.tradelines.ownership_status IS 'Unverified supplemental PDF reading. Report acceptance does not independently verify this field.';
COMMENT ON COLUMN public.tradelines.opened_on IS 'Unverified supplemental PDF reading. Report acceptance does not independently verify this field.';
COMMENT ON COLUMN public.tradelines.reported_on IS 'Unverified supplemental PDF reading. Report acceptance does not independently verify this field.';

CREATE OR REPLACE FUNCTION public.validate_client_extraction_payload(_payload jsonb)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  item jsonb;
  allowed_models text[] := array['FICO 8','FICO 9','FICO 10','FICO 10T','FICO Bankcard 8','FICO Auto 8','FICO 5 (Equifax)','FICO 4 (TransUnion)','FICO 2 (Experian)','VantageScore 3.0','VantageScore 4.0'];
  allowed_fields text[] := array['inquiries_30d','inquiries_3mo','inquiries_6mo','inquiries_12mo','inquiries_24mo','open_tradelines','utilization_pct','collections_count','chargeoffs_count','delinquent_accounts_count','late_30_count','late_60_count','late_90_count','late_payments_24mo','bankruptcy_on_file','months_since_bankruptcy'];
begin
  if _payload is null or jsonb_typeof(_payload) <> 'object' or pg_column_size(_payload) > 100000 then
    raise exception 'Extraction payload must be an object no larger than 100000 bytes';
  end if;
  if exists (select 1 from jsonb_object_keys(_payload) k where k not in ('parserVersion','provider','reportType','reportDate','pageCount','hasTextLayer','ocrUsed','bureausDetected','scores','fields','tradelines','status')) then
    raise exception 'Extraction payload contains unsupported data';
  end if;
  if coalesce(_payload->>'parserVersion','') !~ '^[A-Za-z0-9._-]{1,40}$' then raise exception 'Invalid parser version'; end if;
  if coalesce(_payload->>'provider','unknown') not in ('smartcredit','identityiq','myscoreiq','unknown') then raise exception 'Invalid report provider'; end if;
  if coalesce(_payload->>'reportType','unknown') not in ('tri_merge','experian','equifax','transunion','unknown') then raise exception 'Invalid report type'; end if;
  if _payload->>'status' not in ('awaiting_manual_entry','partial','unreadable','complete_unverified') then raise exception 'Invalid extraction status'; end if;
  if jsonb_typeof(_payload->'pageCount') <> 'number' or (_payload->>'pageCount')::int < 1 or (_payload->>'pageCount')::int > 80 then raise exception 'Invalid page count'; end if;
  if jsonb_typeof(_payload->'hasTextLayer') <> 'boolean' then raise exception 'Invalid text-layer flag'; end if;
  if _payload ? 'ocrUsed' and jsonb_typeof(_payload->'ocrUsed') <> 'boolean' then raise exception 'Invalid OCR provenance flag'; end if;
  if _payload->>'reportDate' is not null and (jsonb_typeof(_payload->'reportDate') <> 'string' or _payload->>'reportDate' !~ '^\d{4}-\d{2}-\d{2}$') then raise exception 'Invalid report date'; end if;
  if _payload->>'reportDate' is not null then perform (_payload->>'reportDate')::date; end if;
  if jsonb_typeof(_payload->'bureausDetected') <> 'array' or jsonb_array_length(_payload->'bureausDetected') > 3 or exists (select 1 from jsonb_array_elements_text(_payload->'bureausDetected') b where b not in ('experian','equifax','transunion')) then raise exception 'Invalid bureau list'; end if;
  if jsonb_typeof(_payload->'scores') <> 'array' or jsonb_array_length(_payload->'scores') > 12 or jsonb_typeof(_payload->'fields') <> 'array' or jsonb_array_length(_payload->'fields') > 60 or jsonb_typeof(_payload->'tradelines') <> 'array' or jsonb_array_length(_payload->'tradelines') > 200 then raise exception 'Invalid extraction item counts'; end if;

  for item in select value from jsonb_array_elements(_payload->'scores') loop
    if jsonb_typeof(item) <> 'object' or exists (select 1 from jsonb_object_keys(item) k where k not in ('bureau','model','value','scoreDate','sourcePage','confidence','needsReview')) then raise exception 'Invalid score structure'; end if;
    if item->>'bureau' not in ('experian','equifax','transunion') then raise exception 'Invalid score bureau'; end if;
    if item->>'model' is not null and (jsonb_typeof(item->'model') <> 'string' or item->>'model' <> all (allowed_models)) then raise exception 'Unknown or mismatched score model'; end if;
    if jsonb_typeof(item->'value') <> 'number' or (item->>'value')::numeric < 250 or (item->>'value')::numeric > 900 then raise exception 'Invalid score value'; end if;
    if item->>'scoreDate' is not null and (jsonb_typeof(item->'scoreDate') <> 'string' or item->>'scoreDate' !~ '^\d{4}-\d{2}-\d{2}$') then raise exception 'Invalid score date'; end if;
    if item->>'scoreDate' is not null then perform (item->>'scoreDate')::date; end if;
    if jsonb_typeof(item->'sourcePage') <> 'number' or (item->>'sourcePage')::int < 1 or (item->>'sourcePage')::int > (_payload->>'pageCount')::int then raise exception 'Invalid score source page'; end if;
    if item->>'confidence' not in ('high','medium','low') or jsonb_typeof(item->'needsReview') <> 'boolean' then raise exception 'Invalid score review metadata'; end if;
  end loop;

  for item in select value from jsonb_array_elements(_payload->'fields') loop
    if jsonb_typeof(item) <> 'object' or exists (select 1 from jsonb_object_keys(item) k where k not in ('bureau','key','value','sourcePage','confidence','needsReview')) then raise exception 'Invalid field structure'; end if;
    if item->>'bureau' not in ('experian','equifax','transunion') or item->>'key' <> all (allowed_fields) then raise exception 'Invalid field bureau or key'; end if;
    if jsonb_typeof(item->'value') <> 'number' or (item->>'value')::numeric < 0 or (item->>'value')::numeric > 100000 then raise exception 'Invalid field value'; end if;
    if item->>'key' = 'utilization_pct' and (item->>'value')::numeric > 1000 then raise exception 'Invalid utilization value'; end if;
    if item->>'key' <> 'utilization_pct' and (item->>'value')::numeric <> trunc((item->>'value')::numeric) then raise exception 'Count fields must be integers'; end if;
    if item->>'key' = 'bankruptcy_on_file' and (item->>'value')::numeric not in (0,1) then raise exception 'Bankruptcy presence must be explicit yes or no'; end if;
    if jsonb_typeof(item->'sourcePage') <> 'number' or (item->>'sourcePage')::int < 1 or (item->>'sourcePage')::int > (_payload->>'pageCount')::int then raise exception 'Invalid field source page'; end if;
    if item->>'confidence' not in ('high','medium','low') or jsonb_typeof(item->'needsReview') <> 'boolean' then raise exception 'Invalid field review metadata'; end if;
  end loop;

  for item in select value from jsonb_array_elements(_payload->'tradelines') loop
    if jsonb_typeof(item) <> 'object' or exists (select 1 from jsonb_object_keys(item) k where k not in ('bureau','creditor','last4','accountType','balance','creditLimit','isOpen','lateCount','isCollection','isChargeoff','sourcePage','needsReview','metadata')) then raise exception 'Invalid tradeline structure'; end if;
    if item ? 'metadata' then
      if coalesce(_payload->>'provider','unknown') <> 'smartcredit' OR NOT coalesce((_payload->>'hasTextLayer')::boolean,false) OR coalesce((_payload->>'ocrUsed')::boolean,false) then
        raise exception 'Account metadata requires a SmartCredit text-layer report';
      end if;
      if jsonb_typeof(item->'metadata') IS DISTINCT FROM 'object' OR
         NOT (item->'metadata' ?& ARRAY['ownership','openedOn','reportedOn','ownershipPage','openedPage','reportedPage']) OR
         EXISTS (SELECT 1 FROM jsonb_object_keys(item->'metadata') k WHERE k NOT IN ('ownership','openedOn','reportedOn','ownershipPage','openedPage','reportedPage')) then
        raise exception 'Invalid account metadata structure';
      end if;
      if item->'metadata'->>'ownership' IS NOT NULL AND
        (jsonb_typeof(item->'metadata'->'ownership') IS DISTINCT FROM 'string' OR item->'metadata'->>'ownership' NOT IN ('individual','joint','authorized_user','terminated')) then
        raise exception 'Invalid account ownership';
      end if;
      if EXISTS (
        SELECT 1 FROM (VALUES ('ownership','ownershipPage'),('openedOn','openedPage'),('reportedOn','reportedPage')) AS v(value_key,page_key)
        WHERE ((item->'metadata'->>v.value_key IS NULL) <> (item->'metadata'->>v.page_key IS NULL))
          OR CASE WHEN item->'metadata'->>v.page_key IS NULL THEN false
            WHEN jsonb_typeof(item->'metadata'->v.page_key) <> 'number' THEN true
            ELSE (item->'metadata'->>v.page_key)::numeric <> trunc((item->'metadata'->>v.page_key)::numeric)
              OR (item->'metadata'->>v.page_key)::numeric NOT BETWEEN 1 AND (_payload->>'pageCount')::int END
      ) then raise exception 'Invalid metadata source page'; end if;
      if EXISTS (
        SELECT 1 FROM (VALUES ('openedOn'),('reportedOn')) AS v(date_key)
        WHERE item->'metadata'->>v.date_key IS NOT NULL AND
          CASE WHEN jsonb_typeof(item->'metadata'->v.date_key) IS DISTINCT FROM 'string' OR
            item->'metadata'->>v.date_key !~ '^\d{4}-\d{2}-\d{2}$' THEN true
          ELSE _payload->>'reportDate' IS NULL OR (item->'metadata'->>v.date_key)::date < DATE '1990-01-01'
            OR (item->'metadata'->>v.date_key)::date > (_payload->>'reportDate')::date END
      ) then raise exception 'Invalid account metadata date'; end if;
      if item->'metadata'->>'openedOn' IS NOT NULL AND item->'metadata'->>'reportedOn' IS NOT NULL AND
        (item->'metadata'->>'openedOn')::date > (item->'metadata'->>'reportedOn')::date then
        raise exception 'Account opening date is after reporting date';
      end if;
    end if;
    if item->>'bureau' not in ('experian','equifax','transunion') then raise exception 'Invalid tradeline bureau'; end if;
    if coalesce(item->>'creditor','') !~ '^[A-Za-z][A-Za-z0-9 &.,''/-]{1,59}$' or item->>'creditor' ~ '\d{5,}' or item->>'creditor' ~ '\d{3}-\d{2}-\d{4}' then raise exception 'Creditor must be a short masked name without account identifiers'; end if;
    if item->>'last4' is not null and (jsonb_typeof(item->'last4') <> 'string' or item->>'last4' !~ '^\d{4}$') then raise exception 'Only four account-ending digits are allowed'; end if;
    if item->>'accountType' is not null and (jsonb_typeof(item->'accountType') <> 'string' or item->>'accountType' not in ('revolving','installment','mortgage','auto','student','other')) then raise exception 'Invalid account type'; end if;
    if item->>'balance' is not null and (jsonb_typeof(item->'balance') <> 'number' or (item->>'balance')::numeric < 0 or (item->>'balance')::numeric > 1000000000000) then raise exception 'Invalid balance'; end if;
    if item->>'creditLimit' is not null and (jsonb_typeof(item->'creditLimit') <> 'number' or (item->>'creditLimit')::numeric < 0 or (item->>'creditLimit')::numeric > 1000000000000) then raise exception 'Invalid credit limit'; end if;
    if item->>'isOpen' is not null and jsonb_typeof(item->'isOpen') <> 'boolean' then raise exception 'Invalid open-account flag'; end if;
    if item->>'lateCount' is not null and (jsonb_typeof(item->'lateCount') <> 'number' or (item->>'lateCount')::numeric < 0 or (item->>'lateCount')::numeric > 1000 or (item->>'lateCount')::numeric <> trunc((item->>'lateCount')::numeric)) then raise exception 'Invalid late count'; end if;
    if jsonb_typeof(item->'isCollection') <> 'boolean' or jsonb_typeof(item->'needsReview') <> 'boolean' then raise exception 'Invalid tradeline review flags'; end if;
    if item ? 'isChargeoff' and jsonb_typeof(item->'isChargeoff') <> 'boolean' then raise exception 'Invalid charge-off flag'; end if;
    if jsonb_typeof(item->'sourcePage') <> 'number' or (item->>'sourcePage')::int < 1 or (item->>'sourcePage')::int > (_payload->>'pageCount')::int then raise exception 'Invalid tradeline source page'; end if;
  end loop;
end
$function$;
REVOKE ALL ON FUNCTION public.validate_client_extraction_payload(jsonb) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.import_client_extraction(_submission_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  s public.client_extraction_submissions;
  r public.credit_reports;
  score_count int;
  field_count int;
  tradeline_count int;
begin
  select * into s from public.client_extraction_submissions where id = _submission_id for update;
  if not found or not public.is_client_staff(auth.uid(), s.client_id) or not public.has_perm(auth.uid(),'can_edit_extractions') then raise exception 'Only authorized staff can import client extractions'; end if;
  if s.review_status in ('imported','accepted') then return; end if;
  if s.review_status <> 'pending_review' then raise exception 'Submission is not available for import'; end if;
  select * into r from public.credit_reports where id = s.report_id and client_id = s.client_id and document_id = s.document_id;
  if not found then raise exception 'The source report or PDF no longer matches'; end if;
  if exists (select 1 from public.report_fields where report_id = s.report_id) or exists (select 1 from public.tradelines where report_id = s.report_id) then raise exception 'This report already has extracted data'; end if;

  insert into public.report_fields (report_id,client_id,bureau,field_key,score_model,value,status,source_ref,source_page,confidence,needs_review,score_date)
  select s.report_id,s.client_id,x.item->>'bureau','score',nullif(x.item->>'model',''),(x.item->>'value')::numeric,'extracted','Client-submitted automatic read; unverified until staff acceptance',(x.item->>'sourcePage')::int,x.item->>'confidence',true,nullif(x.item->>'scoreDate','')::date
  from jsonb_array_elements(s.payload->'scores') with ordinality x(item,n);
  insert into public.report_fields (report_id,client_id,bureau,field_key,score_model,value,status,source_ref,source_page,confidence,needs_review,score_date)
  select s.report_id,s.client_id,x.item->>'bureau',x.item->>'key',null,(x.item->>'value')::numeric,'extracted','Client-submitted automatic read; unverified until staff acceptance',(x.item->>'sourcePage')::int,x.item->>'confidence',true,null
  from jsonb_array_elements(s.payload->'fields') with ordinality x(item,n);
  insert into public.tradelines (report_id,client_id,bureau,creditor,account_type,account_ref_last4,is_open,balance,credit_limit,late_count,is_collection,is_chargeoff,reconcile_key,source_page,needs_review,extracted,ownership_status,opened_on,reported_on,ownership_source_page,opened_source_page,reported_source_page)
  select s.report_id,s.client_id,x.item->>'bureau',x.item->>'creditor',nullif(x.item->>'accountType',''),nullif(x.item->>'last4',''),nullif(x.item->>'isOpen','')::boolean,nullif(x.item->>'balance','')::numeric,nullif(x.item->>'creditLimit','')::numeric,nullif(x.item->>'lateCount','')::int,coalesce((x.item->>'isCollection')::boolean,false),coalesce((x.item->>'isChargeoff')::boolean,false),case when nullif(x.item->>'last4','') is not null then lower(x.item->>'creditor') || '|' || (x.item->>'last4') else s.id::text || ':account:' || x.n::text end,(x.item->>'sourcePage')::int,true,true,x.item->'metadata'->>'ownership',(x.item->'metadata'->>'openedOn')::date,(x.item->'metadata'->>'reportedOn')::date,(x.item->'metadata'->>'ownershipPage')::int,(x.item->'metadata'->>'openedPage')::int,(x.item->'metadata'->>'reportedPage')::int
  from jsonb_array_elements(s.payload->'tradelines') with ordinality x(item,n);

  score_count := jsonb_array_length(s.payload->'scores');
  field_count := jsonb_array_length(s.payload->'fields');
  tradeline_count := jsonb_array_length(s.payload->'tradelines');
  update public.credit_reports set
    extraction_method='automated', extraction_status=(s.payload->>'status'), extracted_at=now(), detected_provider=(s.payload->>'provider'),
    report_type=case when report_type='unknown' then s.payload->>'reportType' else report_type end,
    report_date=coalesce(report_date,nullif(s.payload->>'reportDate','')::date),
    extraction_summary=jsonb_build_object('parser_version',s.parser_version,'pages',(s.payload->>'pageCount')::int,'text_layer',(s.payload->>'hasTextLayer')::boolean,'ocr_used',coalesce((s.payload->>'ocrUsed')::boolean,false),'bureaus',s.payload->'bureausDetected','scores',score_count,'fields',field_count,'tradelines',tradeline_count,'needs_review',score_count+field_count+tradeline_count,'source','client_submission')
  where id = s.report_id;
  update public.client_extraction_submissions set review_status='imported',reviewed_by=auth.uid(),reviewed_at=now() where id=s.id;
end
$function$;
REVOKE ALL ON FUNCTION public.import_client_extraction(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.import_client_extraction(uuid) TO authenticated;

-- Automatic receipt preserves unverified supplemental metadata as well.
CREATE OR REPLACE FUNCTION public.auto_accept_client_submission()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
DECLARE s public.client_extraction_submissions; r record;
BEGIN
 SELECT * INTO s FROM public.client_extraction_submissions WHERE id=NEW.id FOR UPDATE;
 IF NOT FOUND OR s.review_status <> 'pending_review' THEN RETURN NEW; END IF;
 SELECT cr.id,cr.client_id,cr.document_id,d.uploaded_by,d.category,d.mime_type INTO r
 FROM public.credit_reports cr JOIN public.documents d ON d.id=cr.document_id AND d.client_id=cr.client_id
 WHERE cr.id=s.report_id AND cr.client_id=s.client_id AND cr.document_id=s.document_id;
 IF NOT FOUND OR s.submitted_by IS DISTINCT FROM auth.uid() OR r.uploaded_by IS DISTINCT FROM s.submitted_by
 OR NOT public.is_client_self(s.submitted_by,s.client_id) OR NOT public.has_client_consent(s.submitted_by,s.client_id)
 OR r.category <> 'credit_reports' OR r.mime_type <> 'application/pdf' THEN
 RAISE EXCEPTION 'Automatic extraction ownership or consent mismatch'; END IF;
 PERFORM public.validate_client_extraction_required(s.payload);
 PERFORM public.validate_client_extraction_payload(s.payload);
 IF s.payload->>'status' IN ('unreadable','awaiting_manual_entry') THEN RETURN NEW; END IF;
 IF jsonb_array_length(s.payload->'scores')+jsonb_array_length(s.payload->'fields')+jsonb_array_length(s.payload->'tradelines')=0 THEN RETURN NEW; END IF;
 IF EXISTS(SELECT 1 FROM public.report_fields WHERE report_id=s.report_id) OR EXISTS(SELECT 1 FROM public.tradelines WHERE report_id=s.report_id) THEN RAISE EXCEPTION 'This report already has extracted data'; END IF;
 INSERT INTO public.report_fields(report_id,client_id,bureau,field_key,score_model,value,status,source_ref,source_page,confidence,needs_review,score_date)
 SELECT s.report_id,s.client_id,x.item->>'bureau','score',nullif(x.item->>'model',''),(x.item->>'value')::numeric,'extracted','Automatically received client read; unverified until staff review',(x.item->>'sourcePage')::int,x.item->>'confidence',true,nullif(x.item->>'scoreDate','')::date FROM jsonb_array_elements(s.payload->'scores') WITH ORDINALITY x(item,n);
 INSERT INTO public.report_fields(report_id,client_id,bureau,field_key,score_model,value,status,source_ref,source_page,confidence,needs_review,score_date)
 SELECT s.report_id,s.client_id,x.item->>'bureau',x.item->>'key',null,(x.item->>'value')::numeric,'extracted','Automatically received client read; unverified until staff review',(x.item->>'sourcePage')::int,x.item->>'confidence',true,null FROM jsonb_array_elements(s.payload->'fields') WITH ORDINALITY x(item,n);
 INSERT INTO public.tradelines(report_id,client_id,bureau,creditor,account_type,account_ref_last4,is_open,balance,credit_limit,late_count,is_collection,is_chargeoff,reconcile_key,source_page,needs_review,extracted,ownership_status,opened_on,reported_on,ownership_source_page,opened_source_page,reported_source_page)
 SELECT s.report_id,s.client_id,x.item->>'bureau',x.item->>'creditor',nullif(x.item->>'accountType',''),nullif(x.item->>'last4',''),nullif(x.item->>'isOpen','')::boolean,nullif(x.item->>'balance','')::numeric,nullif(x.item->>'creditLimit','')::numeric,nullif(x.item->>'lateCount','')::int,coalesce((x.item->>'isCollection')::boolean,false),coalesce((x.item->>'isChargeoff')::boolean,false),CASE WHEN nullif(x.item->>'last4','') IS NOT NULL THEN lower(x.item->>'creditor')||'|'||(x.item->>'last4') ELSE s.id::text||':account:'||x.n::text END,(x.item->>'sourcePage')::int,true,true,x.item->'metadata'->>'ownership',(x.item->'metadata'->>'openedOn')::date,(x.item->'metadata'->>'reportedOn')::date,(x.item->'metadata'->>'ownershipPage')::int,(x.item->'metadata'->>'openedPage')::int,(x.item->'metadata'->>'reportedPage')::int FROM jsonb_array_elements(s.payload->'tradelines') WITH ORDINALITY x(item,n);
 UPDATE public.credit_reports SET extraction_method='automated',extraction_status='complete_unverified',extracted_at=now(),detected_provider=s.payload->>'provider',
 report_type=CASE WHEN report_type='unknown' THEN s.payload->>'reportType' ELSE report_type END,report_date=coalesce(report_date,nullif(s.payload->>'reportDate','')::date),
 extraction_summary=jsonb_build_object('parser_version',s.parser_version,'pages',(s.payload->>'pageCount')::int,'text_layer',(s.payload->>'hasTextLayer')::boolean,'ocr_used',coalesce((s.payload->>'ocrUsed')::boolean,false),'bureaus',s.payload->'bureausDetected','scores',jsonb_array_length(s.payload->'scores'),'fields',jsonb_array_length(s.payload->'fields'),'tradelines',jsonb_array_length(s.payload->'tradelines'),'source','client_submission','confirmation','automatic_owner_policy','human_reviewed',false)
 WHERE id=s.report_id;
 UPDATE public.client_extraction_submissions SET review_status='imported',reviewed_by=NULL,reviewed_at=now() WHERE id=s.id;
 RETURN NEW;
END; $function$;
