-- Allow the exact printed total account count and reject fractional PDF page coordinates.
CREATE OR REPLACE FUNCTION public.validate_client_extraction_payload(_payload jsonb)
 RETURNS void
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  item jsonb;
  allowed_models text[] := array['FICO 8','FICO 9','FICO 10','FICO 10T','FICO Bankcard 8','FICO Auto 8','FICO 5 (Equifax)','FICO 4 (TransUnion)','FICO 2 (Experian)','VantageScore 3.0','VantageScore 4.0'];
  allowed_fields text[] := array['inquiries_30d','inquiries_3mo','inquiries_6mo','inquiries_12mo','inquiries_24mo','open_tradelines','total_tradelines','utilization_pct','collections_count','chargeoffs_count','delinquent_accounts_count','late_30_count','late_60_count','late_90_count','late_payments_24mo','bankruptcy_on_file','months_since_bankruptcy'];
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
    if jsonb_typeof(item->'sourcePage') <> 'number' or (item->>'sourcePage')::numeric <> trunc((item->>'sourcePage')::numeric) or (item->>'sourcePage')::int < 1 or (item->>'sourcePage')::int > (_payload->>'pageCount')::int then raise exception 'Invalid score source page'; end if;
    if item->>'confidence' not in ('high','medium','low') or jsonb_typeof(item->'needsReview') <> 'boolean' then raise exception 'Invalid score review metadata'; end if;
  end loop;

  for item in select value from jsonb_array_elements(_payload->'fields') loop
    if jsonb_typeof(item) <> 'object' or exists (select 1 from jsonb_object_keys(item) k where k not in ('bureau','key','value','sourcePage','confidence','needsReview')) then raise exception 'Invalid field structure'; end if;
    if item->>'bureau' not in ('experian','equifax','transunion') or item->>'key' <> all (allowed_fields) then raise exception 'Invalid field bureau or key'; end if;
    if jsonb_typeof(item->'value') <> 'number' or (item->>'value')::numeric < 0 or (item->>'value')::numeric > 100000 then raise exception 'Invalid field value'; end if;
    if item->>'key' = 'utilization_pct' and (item->>'value')::numeric > 1000 then raise exception 'Invalid utilization value'; end if;
    if item->>'key' <> 'utilization_pct' and (item->>'value')::numeric <> trunc((item->>'value')::numeric) then raise exception 'Count fields must be integers'; end if;
    if item->>'key' = 'bankruptcy_on_file' and (item->>'value')::numeric not in (0,1) then raise exception 'Bankruptcy presence must be explicit yes or no'; end if;
    if jsonb_typeof(item->'sourcePage') <> 'number' or (item->>'sourcePage')::numeric <> trunc((item->>'sourcePage')::numeric) or (item->>'sourcePage')::int < 1 or (item->>'sourcePage')::int > (_payload->>'pageCount')::int then raise exception 'Invalid field source page'; end if;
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
    if jsonb_typeof(item->'sourcePage') <> 'number' or (item->>'sourcePage')::numeric <> trunc((item->>'sourcePage')::numeric) or (item->>'sourcePage')::int < 1 or (item->>'sourcePage')::int > (_payload->>'pageCount')::int then raise exception 'Invalid tradeline source page'; end if;
  end loop;
end
$function$;
REVOKE ALL ON FUNCTION public.validate_client_extraction_payload(jsonb) FROM PUBLIC,anon,authenticated;
