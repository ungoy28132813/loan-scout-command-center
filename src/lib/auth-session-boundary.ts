/** Local UI safeguards only. Database policies remain the authority for data access. */
export function authCacheMustReset(
  previousUserId: string | null | undefined,
  nextUserId: string | null,
  cachedUserId: string | undefined,
  event: string,
): boolean {
  if (event === "SIGNED_OUT" || nextUserId === null) return true;
  if (previousUserId !== undefined && previousUserId !== nextUserId) return true;
  return cachedUserId !== undefined && cachedUserId !== nextUserId;
}

type Viewer = {
  active: boolean;
  primary: "owner" | "employee" | "client" | null;
  clientId: string | null;
};

/** Pending users may see their own account and pending dashboard, not staff workspaces. */
export function canRenderWorkspaceRoute(viewer: Viewer, pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/dashboard" || path === "/account") return true;
  if (!viewer.active || !viewer.primary) return false;
  if (viewer.primary === "owner") return true;
  if (viewer.primary === "employee") {
    return (
      path === "/clients" ||
      path.startsWith("/clients/") ||
      path.startsWith("/print/") ||
      path === "/lenders" ||
      path === "/roadmap"
    );
  }
  return (
    viewer.clientId !== null &&
    (path === "/clients/" + viewer.clientId || path === "/print/" + viewer.clientId)
  );
}
