// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SourceReviewQueue, type Candidate } from "./SourceReview";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

afterEach(() => {
  cleanup();
  rpc.mockReset();
});

function candidate(id: string, override: Partial<Candidate> = {}): Candidate {
  return {
    id,
    product_id: id,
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

it("activates only explicitly selected eligible rules through the existing owner RPC", async () => {
  rpc
    .mockResolvedValueOnce({ error: null })
    .mockResolvedValueOnce({ error: { message: "Conflict" } });
  const onDone = vi.fn();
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
