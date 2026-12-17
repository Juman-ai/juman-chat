// SPDX-License-Identifier: AGPL-3.0-or-later
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  type ContentType,
  type Finding,
  type PolicyStatus,
  type ReviewResponse,
  type SuggestMetaResponse,
  type UncheckedClause,
  staffFindingAction,
  staffReview,
  staffSuggestMeta,
} from "@/lib/staff-api";
import { JumanButton } from "./button";
import { DraftPanel } from "./draft-panel";
import { FindingCard } from "./finding-card";
import { FOCUS_RING, StatusBadge, StatusBox, StatusLine } from "./status";

type SuggestField = "title" | "meta_description";

type Fields = {
  title: string;
  meta_description: string;
  body: string;
  keyword: string;
};

const EMPTY_FIELDS: Fields = {
  title: "",
  meta_description: "",
  body: "",
  keyword: "",
};

export function ReviewPanel({ contentTypes = [] }: { contentTypes?: ContentType[] }) {
  const [fields, setFields] = useState<Fields>(EMPTY_FIELDS);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [uncheckedClauses, setUncheckedClauses] = useState<UncheckedClause[]>([]);
  const [skippedChecks, setSkippedChecks] = useState<ReviewResponse["skipped_checks"]>([]);
  const [policyStatus, setPolicyStatus] = useState<PolicyStatus | null>(null);
  const [wordingNotice, setWordingNotice] = useState<string | null>(null);
  const [activeSources, setActiveSources] = useState<string | null>(null);
  const [modelStatus, setModelStatus] = useState<ReviewResponse["model_status"] | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [hasReviewed, setHasReviewed] = useState(false);
  const [staleIds, setStaleIds] = useState<Set<string>>(new Set());
  const [acceptMismatch, setAcceptMismatch] = useState<string | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestion, setSuggestion] = useState<SuggestMetaResponse | null>(null);
  const [acceptedSuggestion, setAcceptedSuggestion] = useState<Set<SuggestField>>(new Set());
  const [selectedContentType, setSelectedContentType] = useState<string | null>(null);

  const manuallyEditedFields = useRef<Set<string>>(new Set());
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function applyResponse(res: ReviewResponse, computedOnly: boolean) {
    if (computedOnly) {
      // Replace only computed findings; keep model findings, unchecked clauses,
      // skipped checks, and model status from the last full review
      setFindings((prev) => [
        ...prev.filter((f) => f.basis !== "computed"),
        ...res.findings,
      ]);
    } else {
      setFindings(res.findings);
      setModelStatus(res.model_status);
      setUncheckedClauses(res.unchecked_clauses);
      setSkippedChecks(res.skipped_checks);
      setPolicyStatus(res.policy_status);
      setWordingNotice(res.wording_notice);
      setActiveSources(res.active_sources_ar);
      setHasReviewed(true);
    }
    // Clear accept mismatch after any re-run (findings are fresh)
    setAcceptMismatch(null);
  }

  async function handleReview() {
    setReviewing(true);
    setStaleIds(new Set());
    manuallyEditedFields.current.clear();
    try {
      const res = await staffReview({ ...fields, computed_only: false });
      applyResponse(res, false);
    } catch {
      /* network errors — keep existing state */
    } finally {
      setReviewing(false);
    }
  }

  const scheduleComputedRerun = useCallback(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(async () => {
      try {
        const res = await staffReview({ ...fields, computed_only: true });
        applyResponse(res, true);
      } catch {
        /* ignore */
      }
    }, 500);
  }, [fields]);

  function handleFieldChange(
    field: keyof Fields,
    value: string,
    isManualTyping: boolean,
  ) {
    setFields((prev) => ({ ...prev, [field]: value }));

    if (isManualTyping) {
      manuallyEditedFields.current.add(field);
      setStaleIds((prev) => {
        const next = new Set(prev);
        for (const f of findings) {
          if (f.basis === "model" && f.field === field) next.add(f.id);
        }
        return next;
      });
    }
  }

  useEffect(() => {
    if (findings.length === 0) return;

    setStaleIds((prev) => {
      const next = new Set(prev);
      for (const f of findings) {
        if (f.quote && !fields[f.field].includes(f.quote)) {
          next.add(f.id);
        }
      }
      return next;
    });

    scheduleComputedRerun();

    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [fields, findings.length, scheduleComputedRerun]);

  function handleAccept(finding: Finding) {
    if (!finding.suggestion || !finding.char_pos) return;
    const [start, end] = finding.char_pos;
    const fieldVal = fields[finding.field];
    // Guard: verify the text at char_pos still matches the quote before replacing.
    // After a previous accept that changed the field length, char_pos may be stale.
    if (fieldVal.slice(start, end) !== finding.quote) {
      setAcceptMismatch(finding.id);
      return;
    }
    setAcceptMismatch(null);
    const updated = fieldVal.slice(0, start) + finding.suggestion + fieldVal.slice(end);
    handleFieldChange(finding.field, updated, false);
  }

  function handleReject(_finding: Finding) {
    // Text unchanged; action already posted by FindingCard
  }

  async function handleCopyFinal() {
    const text = [fields.title, fields.meta_description, fields.body]
      .filter(Boolean)
      .join("\n\n");
    await navigator.clipboard.writeText(text);
    staffFindingAction({
      finding_id: "",
      action: "copy_final",
      check_id: "",
      clause_id: null,
    });
  }

  async function handleSuggest() {
    setSuggesting(true);
    setSuggestion(null);
    setAcceptedSuggestion(new Set());
    try {
      const res = await staffSuggestMeta({
        body: fields.body,
        keyword: fields.keyword || null,
      });
      setSuggestion(res);
    } catch {
      /* network error */
    } finally {
      setSuggesting(false);
    }
  }

  function acceptSuggestion(field: SuggestField) {
    if (!suggestion) return;
    const value = field === "title" ? suggestion.title : suggestion.meta_description;
    // Never overwrite a field the staff member already filled
    if (fields[field].trim()) return;
    handleFieldChange(field, value, false);
    // Keep the line, shown as accepted
    setAcceptedSuggestion((prev) => new Set(prev).add(field));
  }

  function suggestionAction(field: SuggestField) {
    if (acceptedSuggestion.has(field)) {
      return <StatusBadge tone="ok">تم القبول</StatusBadge>;
    }
    const filled = !!fields[field].trim();
    return (
      <div className="flex shrink-0 flex-col items-end gap-1">
        <JumanButton
          level="primary"
          size="sm"
          onClick={() => acceptSuggestion(field)}
          disabled={filled}
        >
          اقبل
        </JumanButton>
        {filled && (
          <StatusLine tone="unchecked" className="text-xs">
            الحقل ممتلئ — لن يُستبدل
          </StatusLine>
        )}
      </div>
    );
  }

  const canSuggest = fields.body.trim().length > 0;

  const inputClass = `w-full rounded-[12px] border border-[var(--juman-line)] bg-[var(--juman-paper)] px-3 py-2 text-sm text-[var(--juman-ink)] ${FOCUS_RING}`;

  // Green only when every check ran; otherwise the same words, as not fully checked
  const zeroFindingsTone = modelStatus === "ok" && skippedChecks.length === 0 ? "ok" : "unchecked";

  // Group unchecked items by server-provided group_ar
  const uncheckedGroups: Map<string, UncheckedClause[]> = new Map();
  for (const uc of uncheckedClauses) {
    const group = uc.group_ar ?? "";
    if (!uncheckedGroups.has(group)) uncheckedGroups.set(group, []);
    uncheckedGroups.get(group)!.push(uc);
  }

  return (
    <div className="flex min-h-screen bg-[var(--juman-paper)]">
      {/* Editor */}
      <div className="flex flex-1 flex-col gap-4 p-6">
        <p className="text-xs text-[var(--juman-muted)]">
          لا تضع بيانات شخصية في النص. يُرسل النص إلى مزوّد النموذج لمراجعته.
        </p>

        {modelStatus === "not_run" && hasReviewed && (
          <StatusBox tone="unchecked" role="status" title="لم تعمل فحوصات النموذج — أعد المحاولة." />
        )}

        {(modelStatus === "failed" || modelStatus === "timeout") && (
          <StatusBox tone="error" role="alert" title="لم تعمل فحوصات الإملاء والنحو — أعد المحاولة." />
        )}

        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold text-[var(--juman-ink)]">العنوان</span>
          <input
            className={inputClass}
            value={fields.title}
            onChange={(e) => handleFieldChange("title", e.target.value, true)}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold text-[var(--juman-ink)]">الوصف التعريفي</span>
          <input
            className={inputClass}
            value={fields.meta_description}
            onChange={(e) => handleFieldChange("meta_description", e.target.value, true)}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold text-[var(--juman-ink)]">النص</span>
          <textarea
            className={`${inputClass} min-h-[300px] resize-y`}
            value={fields.body}
            onChange={(e) => handleFieldChange("body", e.target.value, true)}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold text-[var(--juman-ink)]">
            كلمة مفتاحية (اختياري)
          </span>
          <input
            className={inputClass}
            value={fields.keyword}
            onChange={(e) => handleFieldChange("keyword", e.target.value, true)}
          />
        </label>

        {/* Suggestion proposal */}
        {suggestion && (
          <div className="flex flex-col gap-3 rounded-[16px] border border-[var(--juman-line)] bg-[var(--juman-cream)] p-4">
            <span className="text-sm font-semibold text-[var(--juman-navy)]">اقتراح عنوان ووصف</span>
            {suggestion.title && (
              <div className="flex items-start gap-2">
                <div className="flex-1">
                  <span className="text-xs text-[var(--juman-muted)]">العنوان: </span>
                  <span className="text-sm">{suggestion.title}</span>
                </div>
                {suggestionAction("title")}
              </div>
            )}
            {suggestion.meta_description && (
              <div className="flex items-start gap-2">
                <div className="flex-1">
                  <span className="text-xs text-[var(--juman-muted)]">الوصف: </span>
                  <span className="text-sm">{suggestion.meta_description}</span>
                </div>
                {suggestionAction("meta_description")}
              </div>
            )}
            {suggestion.computed_findings.length > 0 && (
              <StatusLine tone="note" className="text-xs">
                <span className="font-semibold">ملاحظات: </span>
                {suggestion.computed_findings.map((f, i) => (
                  <span key={i}>{f.message}{i < suggestion.computed_findings.length - 1 ? " | " : ""}</span>
                ))}
              </StatusLine>
            )}
          </div>
        )}

        <div className="flex gap-3">
          <JumanButton level="secondary" onClick={handleCopyFinal}>
            انسخ النص النهائي
          </JumanButton>
          <JumanButton
            level="secondary"
            onClick={handleSuggest}
            disabled={!canSuggest}
            loading={suggesting}
            loadingLabel="جارٍ الاقتراح…"
          >
            اقترح عنوانًا ووصفًا
          </JumanButton>
          <JumanButton
            level="primary"
            onClick={handleReview}
            loading={reviewing}
            loadingLabel="جارٍ المراجعة…"
          >
            راجع النص
          </JumanButton>
        </div>

        {/* Content type select — shown only when the tenant has prompt files */}
        {contentTypes.length > 0 && (
          <label className="flex flex-col gap-1" data-testid="content-type-select">
            <span className="text-sm font-semibold text-[var(--juman-ink)]">نوع المحتوى</span>
            <select
              className={`rounded-[12px] border border-[var(--juman-line)] bg-[var(--juman-paper)] px-3 py-2 text-sm text-[var(--juman-ink)] ${FOCUS_RING}`}
              value={selectedContentType ?? ""}
              onChange={(e) => setSelectedContentType(e.target.value || null)}
            >
              <option value="">— اختر —</option>
              {contentTypes.map((ct) => (
                <option key={ct.id} value={ct.id}>{ct.label}</option>
              ))}
            </select>
          </label>
        )}

        {/* Draft panel — always available */}
        <DraftPanel
          keyword={fields.keyword}
          contentType={selectedContentType}
          currentFields={{ title: fields.title, meta_description: fields.meta_description, body: fields.body }}
          onUseDraft={(draft) => {
            handleFieldChange("title", draft.title, false);
            handleFieldChange("meta_description", draft.meta_description, false);
            handleFieldChange("body", draft.body, false);
          }}
        />
      </div>

      {/* Findings sidebar */}
      <aside className="flex w-96 shrink-0 flex-col gap-3 overflow-y-auto border-r border-[var(--juman-line)] bg-[var(--juman-surface)] p-4">
        <h2 className="text-sm font-bold text-[var(--juman-navy)]">النتائج</h2>

        {!hasReviewed && (
          <p data-testid="no-review-yet" className="text-xs text-[var(--juman-muted)]">
            لم تُجرَ مراجعة بعد.
          </p>
        )}

        {hasReviewed && findings.length === 0 && !skippedChecks.some((s) => s.reason === "الحقل فارغ") && (
          <StatusLine testId="zero-findings" tone={zeroFindingsTone} className="text-xs">
            {modelStatus === "ok" ? "لا توجد ملاحظات." : "لا توجد ملاحظات من الفحوصات الحاسوبية."}
          </StatusLine>
        )}

        {acceptMismatch && (
          <StatusLine testId="accept-mismatch" tone="note" className="text-xs">
            تغيّر النص بعد المراجعة. أعد المراجعة.
          </StatusLine>
        )}

        {findings.map((f) => (
          <FindingCard
            key={f.id}
            finding={f}
            stale={staleIds.has(f.id)}
            onAccept={handleAccept}
            onReject={handleReject}
          />
        ))}

        {skippedChecks.length > 0 && (
          <StatusBox tone="unchecked" title="فحوصات لم تُجرَ:" compact>
            {skippedChecks.map((sc) => (
              <p key={sc.check_id}>
                {sc.name}: {sc.reason}
              </p>
            ))}
          </StatusBox>
        )}

        {[...uncheckedGroups.entries()].map(([group, items]) => (
          <div key={group} className="flex flex-col gap-2 rounded-[16px] border border-[var(--juman-line)] bg-[var(--juman-cream)] p-3">
            {group && (
              <span className="text-xs font-semibold text-[var(--juman-ink)]">
                {group}:
              </span>
            )}
            {items.map((uc) => {
              const id = uc.clause_id || uc.rule_id || "";
              const isDga = !!uc.clause_id;
              return (
                <div key={id} className="text-xs text-[var(--juman-ink)]">
                  {isDga ? (
                    <>
                      <span className="font-semibold">{uc.clause_id}</span>
                      <span className="text-[var(--juman-muted)]"> (ص {uc.page})</span>
                      <span className="break-words"> — «{uc.text}»</span>
                    </>
                  ) : (
                    <>
                      <span className="text-[var(--juman-muted)]">ص {uc.page}: </span>
                      <span className="break-words">{uc.text}</span>
                    </>
                  )}
                  {uc.status === "partial" && uc.scope_notice && (
                    <StatusLine tone="unchecked" icon="partial" className="mt-1">
                      فُحص جزئيًا: {uc.scope_notice}
                    </StatusLine>
                  )}
                  {uc.status === "needs_decision" && (
                    <StatusLine tone="note" className="mt-1">
                      {uc.reason}
                    </StatusLine>
                  )}
                  {uc.status === "decided" && (
                    <StatusLine tone="unchecked" className="mt-1">
                      {uc.reason}
                    </StatusLine>
                  )}
                  {uc.status !== "partial" && uc.status !== "needs_decision" && uc.status !== "decided" && (
                    <StatusLine tone="unchecked" className="mt-1">
                      لم يُفحص{uc.reason ? `: ${uc.reason}` : ""}
                    </StatusLine>
                  )}
                </div>
              );
            })}
          </div>
        ))}

        {policyStatus && hasReviewed && (
          <div
            data-testid="policy-status"
            className="rounded-[16px] border border-[var(--juman-line)] bg-[var(--juman-surface)] p-3 text-xs text-[var(--juman-ink)]"
          >
            {policyStatus.has_policy ? (
              <p>
                <span className="font-semibold">سياسة المحتوى: </span>
                {policyStatus.message}
              </p>
            ) : (
              // No written policy: those rules were not checked
              <StatusLine tone="unchecked">
                <span className="font-semibold">سياسة المحتوى: </span>
                {policyStatus.message}
              </StatusLine>
            )}
          </div>
        )}

        {wordingNotice && !activeSources && (
          <p className="text-xs text-[var(--juman-muted)]">{wordingNotice}</p>
        )}

        {activeSources && (
          <p className="text-xs text-[var(--juman-muted)]">{activeSources}</p>
        )}
      </aside>
    </div>
  );
}
