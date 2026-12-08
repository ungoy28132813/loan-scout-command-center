// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CandidateRow, SourceReviewQueue, type Candidate } from "./SourceReview";

const { rpc, from } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc, from } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

afterEach(() => {
  cleanup();
  rpc.mockReset();
  from.mockReset();
});

function candidate(id: string, override: Partial<Candidate> = {}): Candidate {
  return {
    id,
    product_id: id,
    seed_key: "synthetic-source",
    rule_key: "min_annual_income",
    criterion: `Synthetic requirement ${id}`,
    scope: "Synthetic product only",
    review_status: "pending",
    representable: true,
    evidence_status: "primary_source_pending_owner",
    application_mode: "individual",
    requires_verified_facts: true,
    source_title: "Synthetic source",
    source_url: "https://example.com/terms",
    verified_on: new Date().toISOString().slice(0, 10),
    stale_after_days: 180,
    ...override,
  } as Candidate;
}

function freshRows(rows: Candidate[]) {
  from.mockImplementation(() => ({
    select: () => ({
      eq: (_key: string, id: string) => ({
        maybeSingle: async () => ({ data: rows.find((row) => row.id === id) ?? null, error: null }),
      }),
    }),
  }));
}

it("activates only explicitly selected eligible rules through the existing owner RPC", async () => {
  rpc
    .mockResolvedValueOnce({ error: null })
    .mockResolvedValueOnce({ error: { message: "Conflict" } });
  const onDone = vi.fn();
  freshRows([candidate("one"), candidate("two")]);
  render(
    <SourceReviewQueue
      candidates={[
        candidate("one"),
        candidate("two"),
        candidate("note", { representable: false }),
        candidate("stale", { verified_on: "2020-01-01" }),
        candidate("reviewed", { review_status: "approved_active" }),
      ]}
      label={(id) => id}
      isOwner
      onDone={onDone}
    />,
  );
  expect(rpc).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Select all 2 eligible rules" }));
  expect(rpc).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Approve & activate 2 selected rules" }));
  await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  expect(rpc.mock.calls).toEqual([
    ["review_source_candidate", { _id: "one", _decision: "approve_active" }],
    ["review_source_candidate", { _id: "two", _decision: "approve_active" }],
  ]);
});

it("does not expose batch approval to nonowners", () => {
  render(
    <SourceReviewQueue
      candidates={[candidate("one")]}
      label={(id) => id}
      isOwner={false}
      onDone={vi.fn()}
    />,
  );
  expect(screen.queryByRole("button", { name: /Select all/ })).toBeNull();
  expect(rpc).not.toHaveBeenCalled();
});

it("never invokes the approval RPC when a selected candidate changes after rendering", async () => {
  const row = candidate("one");
  freshRows([{ ...row, criterion: "Different current evidence" }]);
  const onDone = vi.fn();
  render(<SourceReviewQueue candidates={[row]} label={(id) => id} isOwner onDone={onDone} />);
  fireEvent.click(screen.getByRole("button", { name: "Select all 1 eligible rules" }));
  fireEvent.click(screen.getByRole("button", { name: "Approve & activate 1 selected rules" }));
  await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  expect(rpc).not.toHaveBeenCalled();
});

it("does not preserve a prior selection after the displayed evidence changes", () => {
  const row = candidate("one");
  const onDone = vi.fn();
  const { rerender } = render(
    <SourceReviewQueue candidates={[row]} label={(id) => id} isOwner onDone={onDone} />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Select all 1 eligible rules" }));
  rerender(
    <SourceReviewQueue
      candidates={[{ ...row, verified_on: "2026-11-29", version_label: "updated" }]}
      label={(id) => id}
      isOwner
      onDone={onDone}
    />,
  );
  expect(screen.getByText(/Selected evidence changed/)).toBeTruthy();
  expect(
    (
      screen.getByRole("button", {
        name: "Approve & activate 0 selected rules",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
  expect(rpc).not.toHaveBeenCalled();
});

it("rejects invalid source links and never submits a single decision against a missing row", async () => {
  const row = candidate("one");
  freshRows([]);
  const onDone = vi.fn();
  const { rerender } = render(
    <CandidateRow c={{ ...row, source_url: "javascript:invalid" }} isOwner onDone={onDone} />,
  );
  expect(screen.queryByRole("link")).toBeNull();
  expect(
    (screen.getByRole("button", { name: "Approve & activate rule" }) as HTMLButtonElement).disabled,
  ).toBe(true);
  rerender(<CandidateRow c={row} isOwner onDone={onDone} />);
  fireEvent.click(screen.getByRole("button", { name: "Approve & activate rule" }));
  await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  expect(rpc).not.toHaveBeenCalled();
});

it("allows independent max_dti_pct approval alongside non-enforced notes while blocking duplicate active rules", async () => {
  rpc.mockResolvedValue({ error: null });
  const onDone = vi.fn();
  const dtiCandidate = candidate("dti-1", {
    product_id: "prod-dti",
    rule_key: "max_dti_pct",
    bureau: null,
    score_model: null,
    lookback_months: null,
    threshold: 45,
    criterion: "Maximum debt-to-income ratio of 45%.",
    scope: "Exact synthetic product only",
  });
  const duplicateCandidate = candidate("dti-dup", {
    product_id: "prod-existing",
    rule_key: "max_dti_pct",
    bureau: null,
    score_model: null,
    lookback_months: null,
    threshold: 50,
    criterion: "Debt-to-income ratio at or below 50%.",
  });
  const qualitativeNote = candidate("note-dti", {
    product_id: "prod-dti",
    rule_key: null,
    threshold: null,
    representable: false,
    criterion: "DTI also considered at application.",
  });
  freshRows([dtiCandidate, duplicateCandidate]);
  render(
    <SourceReviewQueue
      candidates={[dtiCandidate, duplicateCandidate, qualitativeNote]}
      activeRules={[
        {
          product_id: "prod-existing",
          rule_key: "max_dti_pct",
          bureau: null,
          score_model: null,
          lookback_months: null,
          application_mode: "individual",
          input_key: null,
          approval_status: "active",
        },
      ]}
      label={(id) => id}
      isOwner
      onDone={onDone}
    />,
  );
  expect(screen.getByRole("button", { name: "Select all 1 eligible rules" })).toBeTruthy();
  expect(screen.getByText(/already exists in this exact scope/i)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Select all 1 eligible rules" }));
  fireEvent.click(screen.getByRole("button", { name: "Approve & activate 1 selected rules" }));
  await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  expect(rpc.mock.calls).toEqual([
    ["review_source_candidate", { _id: "dti-1", _decision: "approve_active" }],
  ]);
});

it("automatically routes current secondary notes without approval or matching writes", () => {
  const note = candidate("routine", {
    evidence_status: "secondary_source_pending_owner",
    representable: false,
    rule_key: null,
  });
  render(<SourceReviewQueue candidates={[note]} label={(id) => id} isOwner onDone={vi.fn()} />);
  expect(screen.getByText(/Routine research notes \(1\)/)).toBeTruthy();
  expect(screen.getByText(/Rule activation and source exceptions \(0\)/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Keep as source note" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Approve & activate rule" })).toBeNull();
  expect(rpc).not.toHaveBeenCalled();
  expect(from).not.toHaveBeenCalled();
});

it("keeps stale, primary and representable secondary sources in the exception lane", () => {
  const note = candidate("note", {
    evidence_status: "secondary_source_pending_owner",
    representable: false,
  });
  render(
    <SourceReviewQueue
      candidates={[
        { ...note, id: "stale", verified_on: "2020-01-01" },
        { ...note, id: "primary", evidence_status: "primary_source_pending_owner" },
        { ...note, id: "rule", representable: true },
      ]}
      label={(id) => id}
      isOwner
      onDone={vi.fn()}
    />,
  );
  expect(screen.getByText(/Rule activation and source exceptions \(3\)/)).toBeTruthy();
  expect(screen.queryByText(/Routine research notes/)).toBeNull();
  expect(rpc).not.toHaveBeenCalled();
});
