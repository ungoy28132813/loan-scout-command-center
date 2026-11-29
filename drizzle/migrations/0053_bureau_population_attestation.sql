-- A separate staff attestation of exact bureau population and source values.
-- Fingerprint is recomputed from private evidence; no stored raw report values or client data in migration.
CREATE TABLE public.bureau_population_reviews (
 report_id uuid NOT NULL REFERENCES public.credit_reports(id) ON DELETE CASCADE,
 client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
 bureau text NOT NULL CHECK (bureau IN ('transunion','experian','equifax')),
 fingerprint text NOT NULL CHECK (fingerprint ~ '^[a-f0-9]{64}$'),
 reviewed_by uuid NOT NULL REFERENCES public.profiles(id),
 reviewed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(report_id,bureau)
);
ALTER TABLE public.bureau_population_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bureau_population_reviews FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.bureau_population_reviews TO authenticated;
GRANT ALL ON public.bureau_population_reviews TO service_role;
CREATE POLICY "staff read bureau population reviews" ON public.bureau_population_reviews
 FOR SELECT TO authenticated USING (public.is_client_staff(auth.uid(),client_id));
CREATE TRIGGER audit_bureau_population_reviews AFTER INSERT OR UPDATE OR DELETE
 ON public.bureau_population_reviews FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();

-- One statement captures report, summary, accounts, and review state consistently.
CREATE FUNCTION public.bureau_population_evidence(_report_id uuid,_bureau text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=public,pg_catalog AS $fn$
 WITH report AS (
  SELECT r.* FROM public.credit_reports r WHERE r.id=_report_id
   AND _bureau IN ('transunion','experian','equifax')
   AND public.is_client_staff(auth.uid(),r.client_id)
 ), accounts AS (
  SELECT t.*,m.reviewed_at AS metadata_reviewed_at,m.reviewed_by AS metadata_reviewed_by
  FROM report r JOIN public.tradelines t ON t.report_id=r.id AND t.client_id=r.client_id AND t.bureau=_bureau
  LEFT JOIN public.tradeline_metadata_reviews m ON m.id=t.id AND m.report_id=r.id AND m.client_id=r.client_id AND m.report_date=r.report_date
 ), fields AS (
  SELECT f.* FROM report r JOIN public.report_fields f ON f.report_id=r.id AND f.client_id=r.client_id
   AND f.bureau=_bureau AND f.field_key IN ('total_tradelines','open_tradelines')
 ), counts AS (
  SELECT count(*) AS n,count(*) FILTER(WHERE is_open) AS n_open,
   count(DISTINCT lower(regexp_replace(trim(creditor),'\s+',' ','g'))||'|'||account_ref_last4) AS n_distinct,
   coalesce(bool_and((metadata_reviewed_at IS NOT NULL AND NOT needs_review AND is_open IS NOT NULL
    AND source_page BETWEEN 1 AND 80 AND trim(creditor)<>'' AND account_ref_last4 ~ '^\d{4}$'
    AND account_type IS NOT NULL) IS TRUE),false) AS all_reviewed,
   coalesce(bool_and((NOT is_open OR account_type IN ('mortgage','auto','student','installment') OR
    (account_type='revolving' AND ownership_status IN ('individual','joint','authorized_user','terminated'))) IS TRUE),false) AS scope_known,
   count(*) FILTER(WHERE account_type='revolving' AND is_open AND ownership_status IN ('individual','joint')) AS owned_n,
   coalesce(bool_and(balance IS NOT NULL AND credit_limit IS NOT NULL AND balance::text NOT IN ('NaN','Infinity','-Infinity') AND credit_limit::text NOT IN ('NaN','Infinity','-Infinity') AND balance>=0 AND credit_limit>0)
    FILTER(WHERE account_type='revolving' AND is_open AND ownership_status IN ('individual','joint')),false) AS owned_known,
   sum(balance) FILTER(WHERE account_type='revolving' AND is_open AND ownership_status IN ('individual','joint')) AS owned_balance,
   sum(credit_limit) FILTER(WHERE account_type='revolving' AND is_open AND ownership_status IN ('individual','joint')) AS owned_limit,
   coalesce(jsonb_agg(to_jsonb(accounts) ORDER BY id),'[]'::jsonb) AS evidence,
   coalesce(jsonb_agg(jsonb_build_object('id',id,'creditor',creditor,'last4',account_ref_last4,'account_type',account_type,
    'is_open',is_open,'balance',balance,'credit_limit',credit_limit,'ownership_status',ownership_status,
    'opened_on',opened_on,'reported_on',reported_on,'source_page',source_page,'ownership_page',ownership_source_page,
    'opened_page',opened_source_page,'reported_page',reported_source_page) ORDER BY id),'[]'::jsonb) AS review_rows
  FROM accounts
 ), printed AS (
  SELECT count(*) FILTER(WHERE field_key='total_tradelines') AS total_rows,
   count(*) FILTER(WHERE field_key='open_tradelines') AS open_rows,
   max(value) FILTER(WHERE field_key='total_tradelines') AS total_count,
   max(value) FILTER(WHERE field_key='open_tradelines') AS open_count,
   coalesce(bool_and((status='verified' AND NOT needs_review AND confidence IN ('high','medium')
    AND source_page BETWEEN 1 AND 80 AND value IS NOT NULL AND value::text NOT IN ('NaN','Infinity','-Infinity') AND value>=0 AND value=trunc(value)) IS TRUE),false) AS all_verified,
   coalesce(jsonb_agg(to_jsonb(fields) ORDER BY id),'[]'::jsonb) AS evidence,
   coalesce(jsonb_agg(jsonb_build_object('key',field_key,'value',value,'page',source_page) ORDER BY id),'[]'::jsonb) AS summary_pages
  FROM fields
 ), snapshot AS (
  SELECT r.id,r.client_id,r.report_date,c.*,p.total_count,p.open_count,p.summary_pages,
   (r.extraction_status='verified' AND r.report_date IS NOT NULL AND r.report_date<=CURRENT_DATE
    AND c.n>0 AND c.n=c.n_distinct AND c.all_reviewed AND p.all_verified
    AND p.total_rows=1 AND p.open_rows=1 AND p.total_count=c.n AND p.open_count=c.n_open) IS TRUE AS eligible,
   encode(sha256(convert_to(jsonb_build_array(r.id,r.client_id,r.document_id,r.report_date,r.report_type,r.extraction_status,r.extracted_at,r.detected_provider,c.evidence,p.evidence)::text,'UTF8')),'hex') AS fingerprint
  FROM report r CROSS JOIN counts c CROSS JOIN printed p
 )
 SELECT jsonb_build_object('report_id',s.id,'bureau',_bureau,'report_date',s.report_date,
  'eligible',s.eligible,'fingerprint',s.fingerprint,'total',s.n,'open',s.n_open,
  'confirmed',s.eligible AND coalesce(m.fingerprint=s.fingerprint,false),'review_rows',s.review_rows,'summary_pages',s.summary_pages,
  'owned_utilization_pct',CASE WHEN s.eligible AND m.fingerprint=s.fingerprint AND s.scope_known AND s.owned_n>0 AND s.owned_known AND s.owned_limit>0
   THEN 100*s.owned_balance/s.owned_limit ELSE NULL END)
 FROM snapshot s LEFT JOIN public.bureau_population_reviews m ON m.report_id=s.id AND m.bureau=_bureau AND m.client_id=s.client_id
$fn$;
REVOKE ALL ON FUNCTION public.bureau_population_evidence(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.bureau_population_evidence(uuid,text) TO authenticated;

CREATE FUNCTION public.confirm_bureau_population(_report_id uuid,_bureau text,_fingerprint text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_catalog AS $fn$
DECLARE cid uuid; evidence jsonb;
BEGIN
 SELECT client_id INTO cid FROM public.credit_reports WHERE id=_report_id;
 IF NOT FOUND OR NOT coalesce(public.is_client_staff(auth.uid(),cid),false)
 OR NOT coalesce(public.has_perm(auth.uid(),'can_edit_extractions'),false) THEN
  RAISE EXCEPTION 'Authorized staff review required';
 END IF;
 -- The expected fingerprint comes from the exact evidence displayed for independent PDF review.
 evidence:=public.bureau_population_evidence(_report_id,_bureau);
 IF evidence IS NULL OR (evidence->>'eligible')::boolean IS DISTINCT FROM true
 OR _fingerprint IS DISTINCT FROM evidence->>'fingerprint' THEN
  RAISE EXCEPTION 'Population evidence is incomplete or changed; reload and review the original PDF';
 END IF;
 INSERT INTO public.bureau_population_reviews(report_id,client_id,bureau,fingerprint,reviewed_by)
 VALUES(_report_id,cid,_bureau,_fingerprint,auth.uid())
 ON CONFLICT(report_id,bureau) DO UPDATE SET fingerprint=EXCLUDED.fingerprint,
 reviewed_by=EXCLUDED.reviewed_by,reviewed_at=now(),client_id=EXCLUDED.client_id;
END $fn$;
REVOKE ALL ON FUNCTION public.confirm_bureau_population(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.confirm_bureau_population(uuid,text,text) TO authenticated;
COMMENT ON TABLE public.bureau_population_reviews IS 'Independent staff attestation of every reported account and verified summary counts against original PDF. Only matching current fingerprint is valid; equal counts alone are insufficient. No lender approval inferred.';

-- Derived utilization can satisfy only an explicitly scoped, independently reviewed primary rule.
ALTER TABLE public.lender_rules ADD CONSTRAINT lender_rules_attested_util_scope_chk CHECK (
 rule_key <> 'max_utilization_pct' OR text_threshold IS DISTINCT FROM 'owned_open_revolving'
 OR (requires_verified_facts AND bureau IS NOT NULL AND bureau IN ('transunion','experian','equifax') AND source_tier='verified_primary')
);
ALTER TABLE public.source_review_candidates ADD CONSTRAINT src_attested_util_scope_chk CHECK (
 rule_key IS DISTINCT FROM 'max_utilization_pct' OR text_threshold IS DISTINCT FROM 'owned_open_revolving'
 OR NOT representable OR (requires_verified_facts AND bureau IS NOT NULL AND bureau IN ('transunion','experian','equifax') AND evidence_status='primary_source_pending_owner')
);
