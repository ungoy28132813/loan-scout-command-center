import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import type { GoalType } from "@/lib/business-funding";
import { goalQuestions, type GoalQuestion } from "@/lib/goal-questions";
import { clientGoalRuleDefinitions } from "@/lib/client-goal-rule-definitions";
import { goalAnswerDraft, type GoalAnswerMode } from "@/lib/goal-answer-draft";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusBadge } from "@/components/StatusBadge";

type GoalAnswer = Tables<"goal_questionnaire_answers">;

export function GoalQuestionsPanel({
  clientId,
  goalId,
  goalType,
  staff,
}: {
  clientId: string;
  goalId: string;
  goalType: GoalType;
  staff: boolean;
}) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["goal-answers", goalId, staff, clientId],
    retry: false,
    queryFn: async () => {
      const answers = await supabase
        .from("goal_questionnaire_answers")
        .select("*", { count: "exact" })
        .eq("client_id", clientId)
        .eq("goal_id", goalId);
      if (
        answers.error ||
        answers.count == null ||
        answers.count !== (answers.data?.length ?? 0)
      )
        throw new Error("Goal answers could not be completely loaded.");
      const rules = staff
        ? await supabase
            .from("lender_rules")
            .select(
              "rule_key, input_key, requires_verified_facts, product_id, lender_products(name)",
              { count: "exact" },
            )
            .eq("approval_status", "active")
        : await supabase.rpc("active_goal_question_definitions");
      if (
        rules.error ||
        (staff && (rules.count == null || rules.count !== (rules.data?.length ?? 0)))
      )
        throw new Error("Active goal requirements could not be completely loaded.");
      const definitions = (rules.data ?? []).map((rule) => ({
        ...rule,
        ...("product_id" in rule && typeof rule.product_id === "string"
          ? { product_id: rule.product_id }
          : {}),
        ...("lender_products" in rule &&
        rule.lender_products &&
        typeof rule.lender_products === "object" &&
        "name" in rule.lender_products &&
        typeof rule.lender_products.name === "string"
          ? { product_name: rule.lender_products.name }
          : {}),
      }));
      return {
        answers: answers.data ?? [],
        rules: staff ? definitions : clientGoalRuleDefinitions(definitions),
      };
    },
  });
  if (query.isError)
    return (
      <div className="mt-3 space-y-2 text-xs">
        <p>Goal questions could not be verified. Refresh before saving answers.</p>
        <Button size="sm" variant="outline" onClick={() => void query.refetch()}>
          Retry goal questions
        </Button>
      </div>
    );
  if (!query.data)
    return <p className="mt-3 text-xs text-muted-foreground">Loading goal-specific questions…</p>;
  const questions = goalQuestions(goalType, query.data.rules);
  const saved = () => {
    qc.invalidateQueries({ queryKey: ["goal-answers", goalId] });
    qc.invalidateQueries({ queryKey: ["matching", clientId] });
  };
  return (
    <div className="mt-3 space-y-3 rounded bg-muted/30 p-3">
      <div>
        <div className="label-caps text-muted-foreground">
          Conditional questions for this exact goal
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Answers never transfer to another goal or business. Unknown stays null, self-reported
          stays unverified, and saving never publishes recommendations.
        </p>
      </div>
      {questions.map((question) => {
        const existing = query.data!.answers.find((answer) => answer.question_key === question.key);
        return (
          <GoalAnswerRow
            key={`${question.key}-${existing?.updated_at ?? "new"}`}
            clientId={clientId}
            goalId={goalId}
            question={question}
            existing={existing}
            staff={staff}
            onSaved={saved}
          />
        );
      })}
    </div>
  );
}

function GoalAnswerRow({
  clientId,
  goalId,
  question,
  existing,
  staff,
  onSaved,
}: {
  clientId: string;
  goalId: string;
  question: GoalQuestion;
  existing?: GoalAnswer | undefined;
  staff: boolean;
  onSaved: () => void;
}) {
  const [value, setValue] = useState(
    existing?.value_numeric == null ? (existing?.value_text ?? "") : String(existing.value_numeric),
  );
  const [busy, setBusy] = useState(false);
  const save = async (mode: GoalAnswerMode) => {
    const draft = goalAnswerDraft(question, value, mode, staff);
    if (!draft.answer) return void toast.error(draft.error);
    setBusy(true);
    try {
      const { error } = await supabase.from("goal_questionnaire_answers").upsert(
        {
          client_id: clientId,
          goal_id: goalId,
          question_key: question.key,
          ...draft.answer,
        },
        { onConflict: "goal_id,question_key" },
      );
      if (error) return void toast.error(error.message);
      if (mode === "skip") setValue("");
      toast.success(
        mode === "skip"
          ? "Marked Unknown; no value was inferred"
          : draft.answer.verified
            ? "Verified answer saved; nothing was published"
            : "Saved for this goal only; nothing was published",
      );
      onSaved();
    } catch {
      toast.error("Answer could not be saved. Retry after refreshing.");
    } finally {
      setBusy(false);
    }
  };
  const statusLabel =
    existing?.status === "answered"
      ? existing.verified
        ? `Verified · ${existing.financial_source.replaceAll("_", " ")}`
        : `Unverified · ${existing.financial_source.replaceAll("_", " ")}`
      : "Unknown";
  return (
    <div className="rounded border bg-background p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-sm font-medium" htmlFor={`${goalId}-${question.key}`}>
          {question.label}
        </label>
        <StatusBadge
          value={
            existing?.status === "answered"
              ? existing.verified
                ? "verified"
                : "pending"
              : "unknown"
          }
          label={statusLabel}
        />
      </div>
      {(question.help || question.verificationRequired) && (
        <p className="mt-1 text-xs text-muted-foreground">
          {question.help}{" "}
          {question.verificationRequired &&
            "An active rule requires staff-verified evidence; an unverified answer remains Unknown for that condition."}{" "}
          {question.documentBackedRequired &&
            "Use document-backed verification only after reviewing actual lender documentation for this exact count and goal."}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {question.kind === "application" || question.kind === "yes_no" ? (
          <Select value={value} onValueChange={setValue}>
            <SelectTrigger id={`${goalId}-${question.key}`} className="w-64">
              <SelectValue placeholder="Unknown / choose an answer" />
            </SelectTrigger>
            <SelectContent>
              {question.kind === "application" ? (
                <>
                  <SelectItem value="individual">Individual application</SelectItem>
                  <SelectItem value="joint">Joint application</SelectItem>
                </>
              ) : (
                <>
                  <SelectItem value="yes">Yes</SelectItem>
                  <SelectItem value="no">No</SelectItem>
                </>
              )}
            </SelectContent>
          </Select>
        ) : (
          <Input
            id={`${goalId}-${question.key}`}
            className="max-w-xs"
            type={question.kind === "number" ? "number" : "text"}
            min={question.kind === "number" ? 0 : undefined}
            step={question.kind === "number" ? (question.wholeNumber ? 1 : "any") : undefined}
            maxLength={question.kind === "text" ? 500 : undefined}
            placeholder="Unknown"
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
        )}
        <Button size="sm" disabled={busy} onClick={() => save("save")}>
          Save
        </Button>
        {staff && (
          <Button
            size="sm"
            variant="secondary"
            disabled={busy}
            onClick={() => save(question.documentBackedRequired ? "document_backed" : "verify")}
          >
            {question.documentBackedRequired ? "Save as document-backed" : "Save as verified"}
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={busy} onClick={() => save("skip")}>
          I don’t know / Skip for now
        </Button>
      </div>
    </div>
  );
}
