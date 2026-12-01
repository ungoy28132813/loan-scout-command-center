import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) {
      context.queryClient.clear();
      throw redirect({ to: "/auth" });
    }
    const cached = context.queryClient.getQueryData<{ id: string }>(["me"]);
    if (cached && cached.id !== user.id) context.queryClient.clear();
  },
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});
