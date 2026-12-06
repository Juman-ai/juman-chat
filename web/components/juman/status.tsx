// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Status colours, icons and words: the only place a status colour is chosen.
// Tokens live in app/juman-theme.css (--juman-status-*). A colour never stands
// alone: every status renders an icon and a word, and data-juman-status for tests.

import type { ReactNode } from "react";

export type StatusTone = "error" | "note" | "ok" | "unchecked";

/** "partial" is drawn in the unchecked colour with its own icon. */
export type StatusIconKind = StatusTone | "partial";

// Full class strings so Tailwind can see them.
const TONE_CLASSES: Record<
  StatusTone,
  { text: string; fill: string; line: string }
> = {
  error: {
    text: "text-[var(--juman-status-error-text)]",
    fill: "bg-[var(--juman-status-error-fill)]",
    line: "border-[var(--juman-status-error-line)]",
  },
  note: {
    text: "text-[var(--juman-status-note-text)]",
    fill: "bg-[var(--juman-status-note-fill)]",
    line: "border-[var(--juman-status-note-line)]",
  },
  ok: {
    text: "text-[var(--juman-status-ok-text)]",
    fill: "bg-[var(--juman-status-ok-fill)]",
    line: "border-[var(--juman-status-ok-line)]",
  },
  unchecked: {
    text: "text-[var(--juman-status-unchecked-text)]",
    fill: "bg-[var(--juman-status-unchecked-fill)]",
    line: "border-[var(--juman-status-unchecked-line)]",
  },
};

/** Focus ring for Juman inputs: navy, 2px, 2px offset. */
export const FOCUS_RING =
  "outline-none focus-visible:ring-2 focus-visible:ring-[var(--juman-navy)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--juman-paper)]";

/**
 * Tone of a finding. Computed with a source (published clause or tenant
 * policy): error. Computed with no source, and every model finding: note.
 */
export function findingTone(basis: string, hasSource: boolean): StatusTone {
  return basis === "computed" && hasSource ? "error" : "note";
}

export function basisLabel(basis: string): string {
  return basis === "computed" ? "فحص حاسوبي" : "اقتراح نموذج";
}

/** 16×16 line icons in currentColor. None is directional, so none mirrors in RTL. */
export function StatusIcon({
  kind,
  className = "",
}: {
  kind: StatusIconKind;
  className?: string;
}) {
  const common = {
    viewBox: "0 0 16 16",
    width: 16,
    height: 16,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    focusable: false,
    className: `shrink-0 ${className}`,
  };
  switch (kind) {
    case "error": // octagon with "!"
      return (
        <svg {...common}>
          <path d="M5.2 1.5h5.6l3.7 3.7v5.6l-3.7 3.7H5.2l-3.7-3.7V5.2z" />
          <path d="M8 4.75v3.75" />
          <circle cx="8" cy="11.1" r="0.8" fill="currentColor" stroke="none" />
        </svg>
      );
    case "note": // triangle with "!"
      return (
        <svg {...common}>
          <path d="M8 1.75 14.75 13.75H1.25z" />
          <path d="M8 6v3.5" />
          <circle cx="8" cy="11.6" r="0.8" fill="currentColor" stroke="none" />
        </svg>
      );
    case "ok": // circle with a check
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="6.25" />
          <path d="m5 8.25 2 2 4-4.25" />
        </svg>
      );
    case "unchecked": // dashed circle with "−"
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="6.25" strokeDasharray="2.5 2" />
          <path d="M5.5 8h5" />
        </svg>
      );
    case "partial": // half-filled circle
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="6.25" />
          <path
            d="M8 1.75a6.25 6.25 0 0 1 0 12.5z"
            fill="currentColor"
            stroke="none"
          />
        </svg>
      );
  }
}

/** Small chip: fill, line, icon and a word. */
export function StatusBadge({
  tone,
  icon,
  children,
}: {
  tone: StatusTone;
  icon?: StatusIconKind;
  children: ReactNode;
}) {
  const c = TONE_CLASSES[tone];
  return (
    <span
      data-juman-status={tone}
      className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold ${c.fill} ${c.line} ${c.text}`}
    >
      <StatusIcon kind={icon ?? tone} className="size-3.5" />
      <span>{children}</span>
    </span>
  );
}

/** A line of status text with its icon, no fill. Passes on white, paper and cream. */
export function StatusLine({
  tone,
  icon,
  children,
  as: Tag = "p",
  className = "",
  testId,
}: {
  tone: StatusTone;
  icon?: StatusIconKind;
  children: ReactNode;
  as?: "p" | "span";
  className?: string;
  testId?: string;
}) {
  return (
    <Tag
      data-testid={testId}
      data-juman-status={tone}
      className={`flex items-start gap-1.5 ${TONE_CLASSES[tone].text} ${className}`}
    >
      <StatusIcon kind={icon ?? tone} className="mt-px size-3.5" />
      <span className="min-w-0 break-words">{children}</span>
    </Tag>
  );
}

/** A box: fill, line, icon, a heading word, and optional rows. */
export function StatusBox({
  tone,
  icon,
  title,
  children,
  role,
  compact = false,
  className = "",
}: {
  tone: StatusTone;
  icon?: StatusIconKind;
  title: ReactNode;
  children?: ReactNode;
  role?: "alert" | "status";
  /** Sidebar size: p-3 and text-xs. */
  compact?: boolean;
  className?: string;
}) {
  const c = TONE_CLASSES[tone];
  const size = compact ? "p-3 text-xs" : "px-4 py-2 text-sm";
  return (
    <div
      role={role}
      data-juman-status={tone}
      className={`flex flex-col gap-1 rounded-[16px] border ${size} ${c.fill} ${c.line} ${c.text} ${className}`}
    >
      <p className="flex items-start gap-2 font-semibold">
        <StatusIcon
          kind={icon ?? tone}
          className={compact ? "size-3.5" : "mt-0.5"}
        />
        <span className="min-w-0 break-words">{title}</span>
      </p>
      {children}
    </div>
  );
}
