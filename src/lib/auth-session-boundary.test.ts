import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { authCacheMustReset, canRenderWorkspaceRoute } from "./auth-session-boundary";

describe("session cache isolation", () => {
  it("clears cached private results on sign-out or a different identity", () => {
    const cache = new QueryClient();
    cache.setQueryData(["me"], { id: "synthetic-owner" });
    cache.setQueryData(["directory"], [{ id: "synthetic-client" }]);
    const reset = authCacheMustReset(
      "synthetic-owner",
      "synthetic-employee",
      cache.getQueryData<{ id: string }>(["me"])?.id,
      "SIGNED_IN",
    );
    expect(reset).toBe(true);
    if (reset) cache.clear();
    expect(cache.getQueryData(["directory"])).toBeUndefined();
    expect(cache.getQueryData(["me"])).toBeUndefined();
    expect(authCacheMustReset("a", null, "a", "SIGNED_OUT")).toBe(true);
    expect(authCacheMustReset(undefined, null, "a", "INITIAL_SESSION")).toBe(true);
  });

  it("rejects an initial cached identity mismatch without clearing same-user refreshes", () => {
    expect(authCacheMustReset(undefined, "b", "a", "INITIAL_SESSION")).toBe(true);
    expect(authCacheMustReset("a", "a", "a", "TOKEN_REFRESHED")).toBe(false);
    expect(authCacheMustReset("a", "a", "a", "SIGNED_IN")).toBe(false);
    expect(authCacheMustReset(null, "a", undefined, "SIGNED_IN")).toBe(true);
  });
});

describe("workspace route rendering", () => {
  const owner = { active: true, primary: "owner", clientId: null } as const;
  const employee = { ...owner, primary: "employee" } as const;
  const client = { ...owner, primary: "client", clientId: "synthetic-client" } as const;
  it("limits inactive and pending accounts to their dashboard and own account", () => {
    for (const viewer of [
      { ...owner, active: false },
      { ...owner, primary: null },
    ]) {
      expect(canRenderWorkspaceRoute(viewer, "/dashboard")).toBe(true);
      expect(canRenderWorkspaceRoute(viewer, "/account")).toBe(true);
      for (const path of ["/clients/", "/lenders", "/team", "/security", "/local-ai"])
        expect(canRenderWorkspaceRoute(viewer, path)).toBe(false);
    }
  });

  it("isolates staff-only views and allows a client to print only its own published plan", () => {
    expect(canRenderWorkspaceRoute(owner, "/team")).toBe(true);
    expect(canRenderWorkspaceRoute(employee, "/clients/")).toBe(true);
    expect(canRenderWorkspaceRoute(employee, "/security")).toBe(false);
    expect(canRenderWorkspaceRoute(employee, "/local-ai")).toBe(false);
    expect(canRenderWorkspaceRoute(client, "/clients/")).toBe(false);
    expect(canRenderWorkspaceRoute(client, "/clients/synthetic-client")).toBe(false);
    expect(canRenderWorkspaceRoute(client, "/print/synthetic-client")).toBe(true);
    expect(canRenderWorkspaceRoute(client, "/print/other-client")).toBe(false);
    expect(canRenderWorkspaceRoute(client, "/team")).toBe(false);
  });
});
