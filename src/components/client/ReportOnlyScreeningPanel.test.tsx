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
    catalogCount: 0,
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

it("shows the complete screening catalog by default and preserves evidence ranking", async () => {
  const row = (id: string, product_type: string, supported: boolean) => ({
    product: {
      id,
      product_type,
      name: id,
      lenders: { name: "Synthetic lender" },
      fundingEvidence: { kind: "credit_limit", catalogBounds: null },
    },
    compatibility: {
      group: supported ? 0 : 2,
      met: supported ? ["Credit score"] : [],
      partial: [],
      unknown: [],
      unmet: [],
      notDocumented: supported ? [] : ["Credit score"],
    },
    conditions: [],
    passes: supported ? 1 : 0,
    failures: 0,
    unknowns: 0,
    pending: 0,
    storedResearchCount: id === "Synthetic unsupported card" ? 1 : 0,
    manualReviewReason: supported ? null : "No approved primary rules.",
  });
  const rows = [
    row("Synthetic supported card", "credit_card", true),
    row("Synthetic unsupported card", "credit_card", false),
    row("Synthetic unsupported loan", "personal_loan", false),
  ];
  load.mockResolvedValue({
    reportDate: "2026-11-29",
    warnings: [],
    catalogCount: rows.length,
    rows,
    individualScenario: rows,
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ReportOnlyScreeningPanel clientId="synthetic-client" />
    </QueryClientProvider>,
  );
  expect(await screen.findByText("Credit evidence rank 1")).toBeTruthy();
  expect(screen.getByText(/Synthetic unsupported card/)).toBeTruthy();
  expect(screen.getByText(/Synthetic unsupported loan/)).toBeTruthy();
  expect(screen.getByText(/3\/3 products/).textContent).toContain("100.0%");
  expect(screen.getAllByText("Needs manual review")).toHaveLength(2);
  expect(screen.getAllByText("Approval odds")).toHaveLength(3);
  expect(screen.getAllByText("Estimated credit limit")).toHaveLength(3);
  expect(screen.getAllByText("Not available")).toHaveLength(6);
  expect(
    (
      screen.getByRole("button", {
        name: "Highest historical approval estimate",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  screen.getByRole("button", { name: "Browse unranked products with saved research (1)" }).click();
  await waitFor(() => expect(screen.getByText(/Synthetic unsupported card/)).toBeTruthy());
  expect(screen.queryByText(/Synthetic unsupported loan/)).toBeNull();
  screen.getByRole("button", { name: "Show unranked products (2)" }).click();
  await waitFor(() => expect(screen.getByText(/Synthetic unsupported card/)).toBeTruthy());
  screen.getByRole("button", { name: "Personal loans" }).click();
  await waitFor(() => expect(screen.queryByText(/Synthetic supported card/)).toBeNull());
  expect(screen.getByText(/Synthetic unsupported loan/)).toBeTruthy();
  expect(screen.getByText("Not ranked")).toBeTruthy();
  client.clear();
});

it("reorders modeled cards by approval and median funding without changing evidence ranks", async () => {
  const row = (id: string, probability: number, median: number) => ({
    product: {
      id,
      product_type: "credit_card",
      name: id,
      lenders: { name: "Synthetic lender" },
      fundingEvidence: { kind: "credit_limit", catalogBounds: null },
    },
    compatibility: {
      group: 0,
      met: ["Credit score"],
      partial: [],
      unknown: [],
      unmet: [],
      notDocumented: [],
    },
    conditions: [],
    passes: 1,
    failures: 0,
    unknowns: 0,
    pending: 0,
    storedResearchCount: 0,
    manualReviewReason: null,
    estimation: {
      status: "released_model",
      approvalProbability: probability,
      approvalInterval: [0.3, 0.9],
      estimatedCreditLimit: { lower: median / 2, median, upper: median * 2 },
      estimatedLoanAmount: null,
      release: {
        id: "synthetic-test-only",
        evaluatedOn: "2026-11-29",
        trainCount: 100,
        holdoutCount: 50,
      },
    },
  });
  const rows = [row("A synthetic card", 0.5, 10000), row("B synthetic card", 0.7, 5000)];
  load.mockResolvedValue({
    reportDate: "2026-11-29",
    warnings: [],
    catalogCount: rows.length,
    rows,
    individualScenario: rows,
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ReportOnlyScreeningPanel clientId="synthetic-client" />
    </QueryClientProvider>,
  );
  await screen.findByText("70%");
  expect(screen.queryByText("Not available without validated outcome data.")).toBeNull();
  const firstCard = () => screen.getAllByRole("article")[0]?.textContent;
  expect(firstCard()).toContain("A synthetic card");
  screen.getByRole("button", { name: "Highest historical approval estimate" }).click();
  await waitFor(() => expect(firstCard()).toContain("B synthetic card"));
  expect(firstCard()).toContain("Credit evidence rank 1 (tied)");
  screen.getByRole("button", { name: "Highest estimated median funding" }).click();
  await waitFor(() => expect(firstCard()).toContain("A synthetic card"));
  expect(firstCard()).toContain("$10,000");
  client.clear();
});

it("shows research and catalog-only entries with no unsupported ranking", async () => {
  const row = (id: string, notes: number) => ({
    product: {
      id,
      name: id,
      product_type: "business_credit_card",
      lenders: { name: "Synthetic lender" },
      fundingEvidence: { kind: "credit_limit", catalogBounds: null },
      application_pull_risk: "Synthetic disclosure; inquiry type unknown.",
      application_url: notes ? "https://apply.example.com/card" : "https://example.com/old-apply",
      application_url_source_url: "https://example.com/disclosure",
      application_url_verified_on: notes ? "2026-11-17" : "2026-01-01",
      official_url: "https://example.com/card",
      pull_risk_source_url: "https://example.com/disclosure",
    },
    compatibility: {
      group: 2,
      met: [],
      partial: [],
      unknown: [],
      unmet: [],
      notDocumented: ["Credit score"],
    },
    conditions: [],
    passes: 0,
    failures: 0,
    unknowns: 0,
    pending: 0,
    storedResearchCount: notes,
    activeRuleCount: 0,
    researchReviewDue: notes,
    researchSnapshotDate: "2026-11-30T12:00:00Z",
    manualReviewReason: "No approved primary rules.",
    storedReferences: notes
      ? [
          {
            id: "synthetic-note",
            ruleKey: "min_score",
            label: "Stored reference",
            threshold: 620,
            readings: [],
            limitation: "Version unknown.",
          },
        ]
      : [],
    storedResearch: [],
  });
  const rows = [row("Synthetic research card", 1), row("Synthetic catalog-only card", 0)];
  load.mockResolvedValue({
    reportDate: "2026-11-29",
    warnings: [],
    catalogCount: rows.length,
    rows,
    individualScenario: rows,
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ReportOnlyScreeningPanel clientId="synthetic-client" />
    </QueryClientProvider>,
  );
  expect(await screen.findByText(/Synthetic research card/)).toBeTruthy();
  expect(screen.getByText(/0 of 2 products have active rules; 1 have saved research/)).toBeTruthy();
  expect(screen.getByText(/1 saved research item\(s\) require source review/)).toBeTruthy();
  expect(screen.getByText("Stored reference: 620")).toBeTruthy();
  expect(screen.getByText(/Reference only; not an approval prediction/)).toBeTruthy();
  expect(screen.getByText(/Synthetic catalog-only card/)).toBeTruthy();
  expect(screen.getAllByText("Not ranked")).toHaveLength(2);
  expect(screen.getAllByText(/Synthetic disclosure; inquiry type unknown/)).toHaveLength(2);
  expect(screen.getAllByRole("link", { name: "Disclosure source" })).toHaveLength(2);
  expect(
    screen
      .getByRole("link", { name: "Open verified lender application / rate-check page" })
      .getAttribute("href"),
  ).toBe("https://apply.example.com/card");
  expect(screen.getByRole("link", { name: "Destination source" })).toBeTruthy();
  expect(screen.getByText(/Saved application destination requires source review/)).toBeTruthy();
  expect(
    screen.getByRole("link", { name: /Open official product page/ }).getAttribute("href"),
  ).toBe("https://example.com/card");
  expect(
    screen.getAllByRole("link").some((link) => link.getAttribute("href")?.includes("old-apply")),
  ).toBe(false);
  screen.getByRole("button", { name: "Hide unranked products (2)" }).click();
  await waitFor(() => expect(screen.queryByText(/Synthetic research card/)).toBeNull());
  screen.getByRole("button", { name: "Show unranked products (2)" }).click();
  expect(await screen.findByText(/Synthetic catalog-only card/)).toBeTruthy();
  client.clear();
});
