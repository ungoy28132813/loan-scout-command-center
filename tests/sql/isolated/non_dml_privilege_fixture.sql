-- Synthetic PostgreSQL 17 fixture. NEVER execute on an application database.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE ROLE synthetic_inherited NOLOGIN;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
CREATE TABLE public.synthetic_broad(id integer PRIMARY KEY, note text NOT NULL);
ALTER TABLE public.synthetic_broad ENABLE ROW LEVEL SECURITY;
CREATE POLICY synthetic_select ON public.synthetic_broad FOR SELECT TO authenticated USING (true);
CREATE POLICY synthetic_insert ON public.synthetic_broad FOR INSERT TO authenticated WITH CHECK (id > 0);
CREATE POLICY synthetic_update ON public.synthetic_broad FOR UPDATE TO authenticated USING (true) WITH CHECK (id > 0);
CREATE POLICY synthetic_delete ON public.synthetic_broad FOR DELETE TO authenticated USING (true);
CREATE TABLE public.synthetic_restricted(id integer PRIMARY KEY, note text);
ALTER TABLE public.synthetic_restricted ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.synthetic_restricted FROM anon, authenticated;
GRANT SELECT ON public.synthetic_restricted TO authenticated;
GRANT UPDATE(note) ON public.synthetic_restricted TO authenticated;
CREATE TABLE public.synthetic_audit(id integer PRIMARY KEY);
ALTER TABLE public.synthetic_audit ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.synthetic_trigger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.note := trim(NEW.note);
  RETURN NEW;
END
$$;
CREATE TRIGGER synthetic_trim BEFORE INSERT OR UPDATE ON public.synthetic_broad
FOR EACH ROW EXECUTE FUNCTION public.synthetic_trigger();
INSERT INTO public.synthetic_broad VALUES (1,'baseline');
INSERT INTO public.synthetic_restricted VALUES (1,'restricted');
-- A table in another schema must remain unchanged.
CREATE SCHEMA synthetic_other;
CREATE TABLE synthetic_other.untouched(id integer);
GRANT ALL ON synthetic_other.untouched TO anon,authenticated;
-- Simulate a platform-specific creator without changing its defaults.
CREATE ROLE supabase_admin NOLOGIN;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
