-- New recommendation links cannot cross funding goals; historical unchanged links remain readable.
CREATE OR REPLACE FUNCTION public.guard_application_links()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_goal public.funding_goals; v_match public.match_results; v_run public.match_runs;
BEGIN
  IF NEW.goal_id IS NOT NULL THEN
    SELECT * INTO v_goal FROM public.funding_goals WHERE id = NEW.goal_id;
    IF NOT FOUND OR v_goal.client_id <> NEW.client_id THEN RAISE EXCEPTION 'Application goal must belong to the same client'; END IF;
  END IF;
  IF NEW.match_result_id IS NOT NULL THEN
    SELECT * INTO v_match FROM public.match_results WHERE id = NEW.match_result_id;
    IF NOT FOUND OR v_match.client_id <> NEW.client_id THEN RAISE EXCEPTION 'Recommendation must belong to the same client'; END IF;
    IF NEW.product_id IS NOT NULL AND v_match.product_id <> NEW.product_id THEN RAISE EXCEPTION 'Recommendation and application products must match'; END IF;
    IF TG_OP = 'INSERT' OR NEW.match_result_id IS DISTINCT FROM OLD.match_result_id OR NEW.goal_id IS DISTINCT FROM OLD.goal_id OR NEW.product_id IS DISTINCT FROM OLD.product_id THEN
      SELECT * INTO v_run FROM public.match_runs WHERE id=v_match.run_id;
      IF NOT FOUND OR NEW.goal_id IS NULL OR NEW.product_id IS NULL OR v_run.client_id IS DISTINCT FROM NEW.client_id OR v_run.goal_id IS DISTINCT FROM NEW.goal_id THEN RAISE EXCEPTION 'New recommendation link must match the exact client, product and funding goal'; END IF;
    END IF;
  END IF;
  NEW.updated_by := auth.uid();
  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status AND NEW.status_date = OLD.status_date THEN
    NEW.status_date := now();
  END IF;
  RETURN NEW;
END $function$;
