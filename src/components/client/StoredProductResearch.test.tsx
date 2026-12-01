// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { StoredProductResearch } from "./StoredProductResearch";
import type { StoredResearchCandidate } from "@/lib/pending-research";
import { PREPARATION_NOTES } from "@/lib/priority-preparation";

const note = PREPARATION_NOTES.find((entry) => entry.seed === "bestegg-2026-02-prequal-stage")!;
const other = PREPARATION_NOTES.find(
  (entry) => entry.seed === "fifththird-truly-simple-2026-launch-terms",
)!;

function row(entry: typeof note): StoredResearchCandidate {
  return {
    id: entry.seed,
    seed_key: entry.seed,
    product_id: entry.product,
    source_url: entry.source,
    version_label: entry.version,
    evidence_status: "primary_source_pending_owner",
    review_status: "pending",
    representable: false,
    verified_on: "2026-11-30",
    stale_after_days: 30,
    effective_date: null,
    criterion: "Synthetic source criterion",
    scope: "Synthetic product scope",
    source_title: "Synthetic source",
    source_locator: null,
    not_enforced_reason: null,
    rule_key: null,
    threshold: null,
    bureau: null,
    score_model: null,
    lookback_months: null,
  };
}

afterEach(cleanup);

describe("stored product preparation plan", () => {
  it("renders only the selected product's current action and source", () => {
    render(
      <StoredProductResearch
        items={[row(note), row(other)]}
        productId={note.product}
        snapshotDate="2026-12-01T12:00:00Z"
      />,
    );
    expect(screen.getByText(note.action)).toBeTruthy();
    expect(screen.queryByText(other.action)).toBeNull();
    expect(screen.getByRole("link", { name: "Preparation source" }).getAttribute("href")).toBe(
      note.source,
    );
  });

  it("renders recheck instructions rather than outdated action text", () => {
    render(
      <StoredProductResearch
        items={[{ ...row(note), version_label: "changed" }]}
        productId={note.product}
        snapshotDate="2026-12-01T12:00:00Z"
      />,
    );
    expect(screen.getByText(/Source version changed or is missing/)).toBeTruthy();
    expect(screen.queryByText(note.action)).toBeNull();
    expect(screen.queryByText(note.limitation)).toBeNull();
  });
});

it("renders conditional applicability separately from advisory guidance", () => {
  const conditional = PREPARATION_NOTES.find(
    (entry) => entry.seed === "bestegg-2025-11-state-amount-minima",
  )!;
  render(
    <StoredProductResearch
      items={[row(note), row(conditional)]}
      productId={note.product}
      snapshotDate="2026-12-01T12:00:00Z"
    />,
  );
  expect(screen.getByText("Conditional check")).toBeTruthy();
  expect(screen.getByText("Advisory guidance")).toBeTruthy();
  expect(screen.getByText(/Check applicability:/)).toBeTruthy();
  expect(screen.getByText(/Confirmation required; no pass or fail inferred/)).toBeTruthy();
});
