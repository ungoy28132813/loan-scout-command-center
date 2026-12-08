import { useRef, useState } from "react";
import {
  preparationNote,
  preparationVersionMismatch,
  truistIllustrativeCap,
} from "@/lib/priority-preparation";
import { toast } from "sonner";
import { ExternalLink } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { evidencePriority, orderEvidence } from "@/lib/evidence-priority";
import { storedReferenceFreshness } from "@/lib/stored-credit-reference";
import { classifyPreparation, LENDER_RULE_LABEL } from "@/lib/lender-rule-workflow";
import { validHttpsUrl } from "@/lib/lender-research";
import {
  sourceActivationBlock,
  sourceDecisionBlock,
  sourceReviewKey,
  isRoutineSourceNote,
  type SourceDecision,
} from "@/lib/source-review-integrity";
import {
  isPartialCriterionRuleKey,
  type ActiveRuleScope,
} from "@/lib/partial-criterion-underwriting";
import type { Tables } from "@/integrations/supabase/types";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/StatusBadge";

export type Candidate = Tables<"source_review_candidates">;
async function decideCurrentSource(
  c: Candidate,
  decision: SourceDecision,
  activeRules: readonly ActiveRuleScope[] = [],
): Promise<void> {
  const current = await supabase
    .from("source_review_candidates")
    .select("*")
    .eq("id", c.id)
    .maybeSingle();
  if (current.error) throw new Error("Source could not be refreshed. Review it again.");
  const blocked = sourceDecisionBlock(c, current.data, decision, new Date(), activeRules);
  if (blocked) throw new Error(blocked);
  const { error } = await supabase.rpc("review_source_candidate", {
    _id: c.id,
    _decision: decision,
  });
  if (error) throw new Error(error.message);
}

const STATUS_LABEL: Record<string, string> = {
  pending: "awaiting source review",
  approved_active: "owner approved · active rule",
  kept_as_note: "source note · not enforced",
  rejected: "rejected",
};

export function CandidateRow({
  c,
  productLabel,
  isOwner,
  activeRules = [],
  onDone,
}: {
  c: Candidate;
  productLabel?: string;
  isOwner: boolean;
  activeRules?: readonly ActiveRuleScope[];
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const routine = isRoutineSourceNote(c, new Date());
  const prep = preparationNote(c);
  const priority = evidencePriority(c);
  const reviewDue = storedReferenceFreshness(c, new Date()) === "review_due";
  const activationBlock = sourceActivationBlock(c, new Date(), activeRules);
  const decide = async (d: SourceDecision) => {
    if (!isOwner || inFlight.current || c.review_status !== "pending") return;
    if (d === "approve_active" && sourceActivationBlock(c, new Date(), activeRules)) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await decideCurrentSource(c, d, activeRules);
      toast.success(d === "approve_active" ? "Activated; re-run matching to apply" : "Saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Source review could not be completed.");
    } finally {
      inFlight.current = false;
      setBusy(false);
      onDone();
    }
  };
  return (
    <div className="rounded border p-3 text-sm">
      {productLabel && <div className="text-xs text-muted-foreground">{productLabel}</div>}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <b>{c.criterion}</b>
          <div className="text-xs text-muted-foreground">Scope: {c.scope}</div>
        </div>
        <span className="flex flex-wrap items-center gap-1">
          <StatusBadge
            value={
              c.review_status === "approved_active"
                ? "verified"
                : c.review_status === "rejected"
                  ? "fail"
                  : "pending"
            }
            label={
              routine
                ? "Automatically routed · reference only"
                : (STATUS_LABEL[c.review_status] ?? c.review_status)
            }
          />
          <StatusBadge
            value={c.representable ? "verified" : "unknown"}
            label={c.representable ? "engine can check" : "note only — not enforced"}
          />
        </span>
      </div>
      {priority.community && (
        <p className="mt-1 text-xs text-muted-foreground">
          Community observation · research priority {priority.priority}/100 · publication{" "}
          {c.effective_date ?? "Unknown"}. Not an approval probability or lender requirement.
        </p>
      )}
      {c.representable && (
        <div className="mt-1 text-xs text-muted-foreground">
          Engine scope: {c.application_mode} applications
          {c.rule_key ? ` · ${c.rule_key}` : ""}
          {c.bureau ? ` · ${c.bureau}` : ""}
          {c.threshold != null ? ` · threshold ${c.threshold}` : ""}
          {c.input_key ? ` · goal/business input ${c.input_key}` : ""}
          {c.requires_verified_facts ? " · staff-verified facts required" : ""}
          {c.rule_key === "allowed_states" ? ` · states ${c.text_threshold ?? "Unknown"}` : ""}
          {isPartialCriterionRuleKey(c.rule_key)
            ? " · independently executable while other lender criteria remain unknown"
            : ""}
        </div>
      )}
      {!c.representable && c.not_enforced_reason && (
        <div className="mt-1 text-xs text-muted-foreground">
          Why not enforced: {c.not_enforced_reason}
        </div>
      )}
      <div className="mt-1 text-xs text-muted-foreground">
        Source:{" "}
        {validHttpsUrl(c.source_url) ? (
          <a
            href={c.source_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 underline"
          >
            {c.source_title}
            <ExternalLink className="h-3 w-3" />
          </a>
        ) : (
          <span>{c.source_title} (invalid source link)</span>
        )}
        {c.source_locator ? ` · ${c.source_locator}` : ""} · public source checked {c.verified_on}
        {c.effective_date ? ` · effective ${c.effective_date}` : ""}
        {c.version_label ? ` · version ${c.version_label}` : ""} ·{" "}
        {c.evidence_status.replace(/_/g, " ")}
        {reviewDue && <b> · source review due; recheck required</b>}
      </div>
      {preparationVersionMismatch(c) && (
        <p className="mt-2 text-xs">Source version changed; recheck preparation guidance.</p>
      )}
      {prep && <PriorityPreparation note={prep} stale={reviewDue} />}
      {c.source_excerpt && (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs font-medium">Source excerpt</summary>
          <div className="mt-1 max-h-56 overflow-auto whitespace-pre-wrap rounded bg-muted p-2 text-xs">
            {c.source_excerpt}
          </div>
        </details>
      )}
      {isOwner && c.review_status === "pending" && c.representable && activationBlock && (
        <p className="mt-2 text-xs text-destructive">{activationBlock}</p>
      )}
      {isOwner && c.review_status === "pending" && (
        <div className="mt-2 flex flex-wrap gap-2">
          {c.representable && (
            <Button
              size="sm"
              disabled={busy || activationBlock !== null}
              onClick={() => decide("approve_active")}
            >
              Approve & activate rule
            </Button>
          )}
          {!routine && (
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => decide("keep_note")}
            >
              Keep as source note
            </Button>
          )}
          <Button size="sm" variant="outline" disabled={busy} onClick={() => decide("reject")}>
            Reject
          </Button>
        </div>
      )}
    </div>
  );
}

export function SourceReviewQueue({
  candidates,
  label,
  isOwner,
  activeRules = [],
  onDone,
}: {
  candidates: Candidate[];
  label: (productId: string) => string;
  isOwner: boolean;
  activeRules?: readonly ActiveRuleScope[];
  onDone: () => void;
}) {
  const [batchBusy, setBatchBusy] = useState(false);
  const batchInFlight = useRef(false);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const now = new Date();
  const routine = orderEvidence(candidates.filter((c) => isRoutineSourceNote(c, now)));
  const pending = orderEvidence(
    candidates.filter((c) => c.review_status === "pending" && !isRoutineSourceNote(c, now)),
  );
  pending.sort((a, b) => Number(b.representable) - Number(a.representable));
  const eligible = pending.filter((c) => sourceActivationBlock(c, now, activeRules) === null);
  const selectedCandidates = eligible.filter((c) => selected[c.id] === sourceReviewKey(c));
  const changedSelections = Object.keys(selected).length - selectedCandidates.length;
  const activateSelected = async () => {
    if (!isOwner || batchInFlight.current || !selectedCandidates.length || changedSelections)
      return;
    batchInFlight.current = true;
    setBatchBusy(true);
    let activated = 0;
    let failed = 0;
    try {
      for (const c of selectedCandidates) {
        try {
          await decideCurrentSource(c, "approve_active", activeRules);
          activated++;
        } catch {
          failed++;
        }
      }
      if (activated) toast.success(`${activated} rule(s) activated. Re-run matching to apply.`);
      if (failed) toast.error(`${failed} not activated; refresh and review individually.`);
    } finally {
      setSelected({});
      batchInFlight.current = false;
      setBatchBusy(false);
      onDone();
    }
  };
  if (!pending.length && !routine.length) return null;
  return (
    <Card className="mb-4 border-gold">
      <CardHeader>
        <CardTitle className="label-caps">Underwriting source workflow</CardTitle>
        <p className="text-sm text-muted-foreground">
          Routine secondary notes are routed automatically for reference without changing their
          review status or underwriting. Primary evidence and exceptions remain separate from active
          rules. Only the owner can activate an executable rule.
        </p>
      </CardHeader>
      <CardContent className="space-y-2">
        {routine.length > 0 && (
          <details className="rounded border p-3">
            <summary className="cursor-pointer font-medium">
              Routine research notes ({routine.length}) · no approval needed to read
            </summary>
            <p className="my-2 text-xs text-muted-foreground">
              Automatically classified for reference only. Not verified, not activated, and no
              changes to recommendations.
            </p>
            {routine.map((c) => (
              <CandidateRow
                key={c.id}
                c={c}
                productLabel={label(c.product_id)}
                isOwner={isOwner && !batchBusy}
                activeRules={activeRules}
                onDone={onDone}
              />
            ))}
          </details>
        )}
        <p className="text-sm font-medium">
          Rule activation and source exceptions ({pending.length})
        </p>
        {isOwner && eligible.length > 0 && (
          <div className="space-y-2 rounded border p-3 text-sm">
            <p className="font-medium">Approve multiple reviewed rules</p>
            <p className="text-xs text-muted-foreground">
              Select only criteria you have reviewed. Each rule uses the existing owner-only
              approval function. Notes and stale sources cannot be selected.
            </p>
            <Button
              size="sm"
              variant="outline"
              disabled={batchBusy}
              onClick={() =>
                setSelected(Object.fromEntries(eligible.map((c) => [c.id, sourceReviewKey(c)])))
              }
            >
              Select all {eligible.length} eligible rules
            </Button>
            {eligible.map((c) => (
              <label key={c.id} className="flex items-start gap-2 text-xs">
                <input
                  type="checkbox"
                  disabled={batchBusy}
                  checked={selectedCandidates.some((item) => item.id === c.id)}
                  onChange={(event) =>
                    setSelected((current) => {
                      const next = { ...current };
                      if (event.target.checked) next[c.id] = sourceReviewKey(c);
                      else delete next[c.id];
                      return next;
                    })
                  }
                />
                <span>
                  {label(c.product_id)}: {c.criterion}
                </span>
              </label>
            ))}
            {changedSelections > 0 && (
              <div className="space-y-1 text-xs text-destructive">
                <p>Selected evidence changed. Review the current records before selecting again.</p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSelected({})}
                  disabled={batchBusy}
                >
                  Clear changed selections
                </Button>
              </div>
            )}
            <Button
              size="sm"
              disabled={batchBusy || selectedCandidates.length === 0 || changedSelections > 0}
              onClick={activateSelected}
            >
              {batchBusy
                ? "Activating..."
                : `Approve & activate ${selectedCandidates.length} selected rules`}
            </Button>
          </div>
        )}
        {pending.map((c) => (
          <CandidateRow
            key={c.id}
            c={c}
            productLabel={label(c.product_id)}
            isOwner={isOwner && !batchBusy}
            activeRules={activeRules}
            onDone={onDone}
          />
        ))}
      </CardContent>
    </Card>
  );
}

function PriorityPreparation({
  note,
  stale,
}: {
  note: NonNullable<ReturnType<typeof preparationNote>>;
  stale: boolean;
}) {
  const [revenue, setRevenue] = useState("");
  const [months, setMonths] = useState("");
  const [entity, setEntity] = useState("");
  const cap =
    revenue.trim() && months.trim() && ["nonprofit", "other"].includes(entity)
      ? truistIllustrativeCap(Number(revenue), Number(months), entity === "nonprofit")
      : null;
  return (
    <section className="mt-2 space-y-1 rounded border p-2 text-xs">
      <p className="font-medium">
        {note.phase} · {LENDER_RULE_LABEL[classifyPreparation(note).ruleType]}
      </p>
      <p>Non-enforced guidance; no eligibility outcome is produced.</p>
      {stale ? (
        <p>Source is stale; recheck current terms before using this step.</p>
      ) : (
        <p>{note.action}</p>
      )}
      <p>{note.limitation}</p>
      {!stale && note.seed === "truist-simple-official-revenue-cap" && (
        <details className="space-y-2">
          <summary className="cursor-pointer">Illustrate the published conditional cap</summary>
          <p>Use hypothetical amounts only. Nothing is saved or used by matching.</p>
          <label className="block">
            Monthly gross revenue ($)
            <input
              className="ml-2 rounded border p-1"
              type="number"
              min="0"
              value={revenue}
              onChange={(event) => setRevenue(event.target.value)}
            />
          </label>
          <label className="block">
            Completed operating months
            <input
              className="ml-2 rounded border p-1"
              type="number"
              min="0"
              step="1"
              value={months}
              onChange={(event) => setMonths(event.target.value)}
            />
          </label>
          <label className="block">
            Entity
            <select
              className="ml-2 rounded border p-1"
              value={entity}
              onChange={(event) => setEntity(event.target.value)}
            >
              <option value="">Unknown</option>
              <option value="nonprofit">Nonprofit</option>
              <option value="other">Other business</option>
            </select>
          </label>
          <p>
            Conditional revenue-based cap:{" "}
            {cap === null
              ? "Unknown"
              : cap.toLocaleString("en-US", { style: "currency", currency: "USD" })}
          </p>
          <p>
            Not an offer. Separate product maximums, asset and financial statement reviews and
            lender underwriting still apply.
          </p>
        </details>
      )}
    </section>
  );
}
