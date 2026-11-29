-- Independent review of supplemental account metadata. Ordinary report acceptance cannot set it.
CREATE TABLE public.tradeline_metadata_reviews (
  id uuid PRIMARY KEY REFERENCES public.tradelines(id) ON DELETE CASCADE,
  report_id uuid NOT NULL REFERENCES public.credit_reports(id) ON DELETE CASCADE,
  client_id uuid NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
  report_date date NOT NULL,
  reviewed_by uuid NOT NULL REFERENCES public.profiles(id),
  reviewed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.tradeline_metadata_reviews ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tradeline_metadata_reviews FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.tradeline_metadata_reviews TO authenticated;
GRANT ALL ON public.tradeline_metadata_reviews TO service_role;
CREATE POLICY "assigned staff read independent metadata review" ON public.tradeline_metadata_reviews
 FOR SELECT TO authenticated USING (public.is_client_staff(auth.uid(),client_id));
CREATE TRIGGER audit_tradeline_metadata_reviews AFTER INSERT OR UPDATE OR DELETE
 ON public.tradeline_metadata_reviews FOR EACH ROW EXECUTE FUNCTION public.audit_trigger();

CREATE FUNCTION public.confirm_tradeline_metadata(_id uuid,_expected jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_catalog AS $fn$
DECLARE t public.tradelines; r public.credit_reports; expected jsonb;
BEGIN
 SELECT * INTO t FROM public.tradelines WHERE id=_id;
 IF NOT FOUND OR NOT coalesce(public.is_client_staff(auth.uid(),t.client_id),false)
 OR NOT coalesce(public.has_perm(auth.uid(),'can_edit_extractions'),false) THEN
  RAISE EXCEPTION 'Only authorized staff can confirm account metadata';
 END IF;
 SELECT * INTO r FROM public.credit_reports WHERE id=t.report_id AND client_id=t.client_id FOR UPDATE;
 IF NOT FOUND OR r.report_date IS NULL OR r.report_date > CURRENT_DATE THEN
  RAISE EXCEPTION 'A valid report snapshot date is required';
 END IF;
 SELECT * INTO t FROM public.tradelines WHERE id=_id AND report_id=r.id AND client_id=r.client_id FOR UPDATE;
 IF NOT FOUND OR NOT coalesce(public.is_client_staff(auth.uid(),t.client_id),false)
 OR NOT coalesce(public.has_perm(auth.uid(),'can_edit_extractions'),false) THEN
  RAISE EXCEPTION 'Account changed; reload and review again';
 END IF;
 IF t.ownership_status IS NULL AND t.opened_on IS NULL AND t.reported_on IS NULL THEN
  RAISE EXCEPTION 'No supplemental readings to confirm';
 END IF;
 IF t.opened_on > r.report_date OR t.reported_on > r.report_date THEN
  RAISE EXCEPTION 'Account dates cannot follow the report date';
 END IF;
 expected := jsonb_build_object(
  'report_date',r.report_date,'report_id',r.id,'bureau',t.bureau,'creditor',t.creditor,
  'account_ref_last4',t.account_ref_last4,'account_type',t.account_type,
  'ownership_status',t.ownership_status,'opened_on',t.opened_on,'reported_on',t.reported_on,
  'ownership_source_page',t.ownership_source_page,'opened_source_page',t.opened_source_page,
  'reported_source_page',t.reported_source_page);
 IF _expected IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Evidence changed; reload and review again'; END IF;
 INSERT INTO public.tradeline_metadata_reviews(id,report_id,client_id,report_date,reviewed_by)
 VALUES(t.id,r.id,t.client_id,r.report_date,auth.uid())
 ON CONFLICT(id) DO UPDATE SET reviewed_by=EXCLUDED.reviewed_by,reviewed_at=now(),
 report_date=EXCLUDED.report_date,report_id=EXCLUDED.report_id,client_id=EXCLUDED.client_id;
END $fn$;
REVOKE ALL ON FUNCTION public.confirm_tradeline_metadata(uuid,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.confirm_tradeline_metadata(uuid,jsonb) TO authenticated;

CREATE FUNCTION public.invalidate_tradeline_metadata_review()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_catalog AS $fn$
BEGIN
 IF TG_TABLE_NAME='tradelines' THEN
  DELETE FROM public.tradeline_metadata_reviews WHERE id=OLD.id;
 ELSE
  DELETE FROM public.tradeline_metadata_reviews WHERE report_id=OLD.id;
 END IF;
 RETURN NEW;
END $fn$;
REVOKE ALL ON FUNCTION public.invalidate_tradeline_metadata_review() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER invalidate_tradeline_metadata_review AFTER UPDATE ON public.tradelines
 FOR EACH ROW WHEN (OLD IS DISTINCT FROM NEW) EXECUTE FUNCTION public.invalidate_tradeline_metadata_review();
CREATE TRIGGER invalidate_report_metadata_review AFTER UPDATE ON public.credit_reports
 FOR EACH ROW WHEN (OLD.report_date IS DISTINCT FROM NEW.report_date OR OLD.document_id IS DISTINCT FROM NEW.document_id
 OR OLD.client_id IS DISTINCT FROM NEW.client_id OR OLD.report_type IS DISTINCT FROM NEW.report_type)
 EXECUTE FUNCTION public.invalidate_tradeline_metadata_review();
COMMENT ON TABLE public.tradeline_metadata_reviews IS 'Staff confirmation of exact known supplemental readings against source PDF. Unknown values stay unknown; does not verify other account facts or lender eligibility. Any account row change or snapshot identity change invalidates confirmation.';

-- Fetch the account and its review atomically under the existing staff RLS policies.
CREATE VIEW public.tradelines_with_metadata_review WITH (security_invoker=true) AS
SELECT t.*, m.report_date AS metadata_review_date, m.reviewed_by AS metadata_reviewed_by,
       m.reviewed_at AS metadata_reviewed_at
FROM public.tradelines t LEFT JOIN public.tradeline_metadata_reviews m
 ON m.id=t.id AND m.report_id=t.report_id AND m.client_id=t.client_id;
REVOKE ALL ON public.tradelines_with_metadata_review FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.tradelines_with_metadata_review TO authenticated,service_role;
CREATE INDEX tradeline_metadata_reviews_report_idx ON public.tradeline_metadata_reviews(report_id);
CREATE INDEX tradeline_metadata_reviews_client_idx ON public.tradeline_metadata_reviews(client_id);
