// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReportOnlyScreeningPanel } from "./ReportOnlyScreeningPanel";

const load = vi.hoisted(() => vi.fn());
vi.mock("@/lib/load-report-only-screening", () => ({ loadReportOnlyScreening: load }));

afterEach(() => {
  cleanup();
  load.mockReset();
});

it("automatically screens on opening and hides an earlier result when refresh fails", async () => {
  load.mockResolvedValueOnce({
    reportDate: "2026-11-29",
    warnings: [],
    rows: [],
    individualScenario: [],
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ReportOnlyScreeningPanel clientId="synthetic-client" />
    </QueryClientProvider>,
  );
  expect(await screen.findByText(/Report date: 2026-11-29/)).toBeTruthy();
  expect(load).toHaveBeenCalledWith("synthetic-client");
  load.mockRejectedValueOnce(new Error("Evidence changed"));
  screen.getByRole("button", { name: "Refresh screening" }).click();
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Evidence changed"));
  expect(screen.queryByText(/Report date: 2026-11-29/)).toBeNull();
  client.clear();
});
