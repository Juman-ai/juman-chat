// SPDX-License-Identifier: AGPL-3.0-or-later
"use client";

import { useState } from "react";
import { type Finding, staffFindingAction } from "@/lib/staff-api";
import { JumanButton } from "./button";
import { StatusBadge, StatusBox, basisLabel, findingTone } from "./status";

function SourceLabel({ finding }: { finding: Finding }) {
  const { source } = finding;
  if (!source) return null;

  if (source.source_type === "dga") {
    const isHeading = finding.clause_id.startsWith("DGA-HEADING");
    const label = isHeading
      ? `القسم ${source.section ?? ""}، صفحة ${source.page ?? ""}`
      : `ضابط ${finding.clause_id}، صفحة ${source.page ?? ""}`;
    return (
      <div className="flex flex-col gap-1 rounded-md bg-[var(--juman-cream)] p-2 text-xs text-[var(--juman-ink)]">
        <span className="font-semibold">
          {label}
        </span>
        {source.doc_title && (
          <span className="text-[var(--juman-muted)]">
            {source.doc_id} — {source.doc_title}
          </span>
        )}
        {source.clause_text && (
          <span className="break-words leading-relaxed">«{source.clause_text}»</span>
        )}
        {source.url ? (
          <a
            href={source.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--juman-navy)] underline"
          >
            فتح المستند
          </a>
        ) : null}
      </div>
    );
  }

  if (source.source_type === "policy") {
    return (
      <span className="text-xs text-[var(--juman-muted)]">
        سياسة الجهة — {source.rule_id ?? ""}
      </span>
    );
  }

  if (source.source_type === "adopted_reference") {
    return (
      <div className="flex flex-col gap-1 rounded-md bg-[var(--juman-cream)] p-2 text-xs text-[var(--juman-ink)]">
        {finding.citation_ar && (
          <span className="font-semibold leading-relaxed">{finding.citation_ar}</span>
        )}
        {source.rule_text && (
          <span className="break-words leading-relaxed">{source.rule_text}</span>
        )}
      </div>
    );
  }

  return null;
}

export function FindingCard({
  finding,
  stale,
  onAccept,
  onReject,
}: {
  finding: Finding;
  stale: boolean;
  onAccept: (finding: Finding) => void;
  onReject: (finding: Finding) => void;
}) {
  const [accepted, setAccepted] = useState(false);
  const tone = findingTone(finding.basis, !!finding.source);
  // Accepting changes the text, which would mark the card stale; an accepted card stays readable
  const faded = stale && !accepted;

  function handleAccept() {
    setAccepted(true);
    onAccept(finding);
    staffFindingAction({
      finding_id: finding.id,
      action: "accept",
      check_id: finding.check_id,
      clause_id: finding.clause_id,
    });
  }

  function handleReject() {
    onReject(finding);
    staffFindingAction({
      finding_id: finding.id,
      action: "reject",
      check_id: finding.check_id,
      clause_id: finding.clause_id,
    });
  }

  const canAccept = finding.suggestion !== null;

  return (
    <div
      className={`flex flex-col gap-2 rounded-[16px] border border-[var(--juman-line)] bg-[var(--juman-surface)] p-3 ${faded ? "opacity-40" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm text-[var(--juman-ink)]">{finding.message}</p>
        <div className="flex shrink-0 items-center gap-1">
          {finding.strength_label && (
            <span className="inline-flex shrink-0 items-center rounded-md border border-[var(--juman-line)] bg-[var(--juman-paper)] px-2 py-0.5 text-xs text-[var(--juman-muted)]">
              {finding.strength_label}
            </span>
          )}
          <StatusBadge tone={tone}>{basisLabel(finding.basis)}</StatusBadge>
        </div>
      </div>

      {(finding.context_ar || finding.quote) && (
        <blockquote className="break-words border-r-2 border-[var(--juman-line)] pr-3 text-xs leading-relaxed text-[var(--juman-muted)]">
          {finding.context_ar ?? finding.quote}
        </blockquote>
      )}

      {finding.suggestion !== null &&
        (accepted ? (
          <StatusBox tone="ok" title="تم القبول" compact>
            <p className="break-words">
              <span className="font-semibold">الاقتراح: </span>
              {finding.suggestion}
            </p>
          </StatusBox>
        ) : (
          <div className="rounded-md border border-[var(--juman-line)] bg-[var(--juman-paper)] p-2 text-xs text-[var(--juman-ink)]">
            <span className="font-semibold">الاقتراح: </span>
            <span className="break-words">{finding.suggestion}</span>
          </div>
        ))}

      <SourceLabel finding={finding} />

      {accepted ? null : canAccept ? (
        <div className="flex gap-2">
          <JumanButton level="secondary" size="sm" onClick={handleReject} disabled={stale}>
            ارفض
          </JumanButton>
          <JumanButton level="primary" size="sm" onClick={handleAccept} disabled={stale}>
            اقبل
          </JumanButton>
        </div>
      ) : (
        <JumanButton level="secondary" size="sm" onClick={handleReject} disabled={stale}>
          تجاهل
        </JumanButton>
      )}
    </div>
  );
}
