// SPDX-License-Identifier: AGPL-3.0-or-later
"use client";

import { type ButtonHTMLAttributes, forwardRef } from "react";

export type ButtonLevel = "primary" | "secondary" | "quiet";
export type ButtonSize = "md" | "sm";

type JumanButtonProps = {
  level?: ButtonLevel;
  size?: ButtonSize;
  loading?: boolean;
  loadingLabel?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className">;

const FOCUS =
  "outline-none focus-visible:ring-2 focus-visible:ring-[var(--juman-navy)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--juman-paper)]";

const LEVEL_CLASSES: Record<ButtonLevel, string> = {
  primary:
    "bg-[var(--juman-navy)] text-[var(--juman-paper)] hover:brightness-[0.92] active:brightness-[0.85]",
  secondary:
    "border border-[var(--juman-line)] bg-[var(--juman-surface)] text-[var(--juman-ink)] hover:brightness-[0.96] active:brightness-[0.92]",
  quiet:
    "text-[var(--juman-ink)] hover:brightness-[0.92] active:brightness-[0.85]",
};

/**
 * Juman button aligned with Apple HIG:
 * - md: 44 px min-height (direct touch target)
 * - sm: 32 px visible, 44 px hit area via padding
 * - 12 px radius, navy focus ring, 40 % disabled opacity
 */
export const JumanButton = forwardRef<HTMLButtonElement, JumanButtonProps>(
  function JumanButton(
    {
      level = "primary",
      size = "md",
      loading = false,
      loadingLabel = "جارٍ …",
      disabled,
      children,
      ...rest
    },
    ref,
  ) {
    const sizeClass =
      size === "md"
        ? "min-h-[44px] px-5 py-2 text-sm"
        : // sm: 32 px visible height; vertical padding pads hit area to 44 px
          "min-h-[32px] px-3 py-1 text-xs before:absolute before:-inset-y-[6px] before:inset-x-0 before:content-['']";

    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={[
          "relative inline-flex shrink-0 items-center justify-center rounded-[12px] font-semibold transition-[filter] disabled:pointer-events-none disabled:opacity-[0.4]",
          FOCUS,
          LEVEL_CLASSES[level],
          sizeClass,
        ].join(" ")}
        {...rest}
      >
        {loading ? loadingLabel : children}
      </button>
    );
  },
);
