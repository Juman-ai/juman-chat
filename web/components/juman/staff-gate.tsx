// SPDX-License-Identifier: AGPL-3.0-or-later
"use client";

import { useState } from "react";
import { staffLogin } from "@/lib/staff-api";
import { JumanButton } from "./button";
import { FOCUS_RING, StatusLine } from "./status";

const ERROR_MESSAGES: Record<string, string> = {
  invalid_code: "رمز الدخول غير صحيح",
  rate_limited: "محاولات كثيرة، حاول لاحقًا",
  network_error: "تعذّر الاتصال بالخادم",
  server_error: "حدث خطأ في الخادم",
};

export function StaffGate({
  onSuccess,
  initialError = null,
  overlay = false,
  onLogout,
}: {
  onSuccess: (tenantId: string) => void;
  // Server message from a 403 (staff workspace closed for this tenant)
  initialError?: string | null;
  // Shown over a mounted workspace after a mid-session 401/403, so its text stays in memory
  overlay?: boolean;
  // Overlay only: a way out that clears the kept text. Needed on a 403, where the gate cannot be passed.
  onLogout?: () => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(initialError);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const result = await staffLogin(code);
    setLoading(false);
    if (result.ok) {
      onSuccess(result.tenantId);
      return;
    }
    if (result.reason === "disabled") {
      setError(result.message);
      return;
    }
    setError(ERROR_MESSAGES[result.reason] ?? "حدث خطأ غير متوقع");
  }

  return (
    <div
      data-testid="staff-gate"
      role={overlay ? "dialog" : undefined}
      aria-modal={overlay ? true : undefined}
      className={
        overlay
          ? // Opaque: the kept text stays in memory but is fully hidden until a valid code is entered
            "fixed inset-0 z-50 flex flex-col items-center justify-center bg-[var(--juman-paper)]"
          : "flex min-h-screen flex-col items-center justify-center bg-[var(--juman-paper)]"
      }
    >
      <form
        onSubmit={handleSubmit}
        className="flex w-full max-w-sm flex-col gap-4 rounded-[16px] border border-[var(--juman-line)] bg-[var(--juman-surface)] p-8 shadow-sm"
      >
        <label
          htmlFor="staff-code"
          className="text-sm font-semibold text-[var(--juman-ink)]"
        >
          رمز الدخول
        </label>
        <input
          id="staff-code"
          type="password"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className={`rounded-[12px] border border-[var(--juman-line)] bg-[var(--juman-paper)] px-3 py-2 text-sm text-[var(--juman-ink)] ${FOCUS_RING}`}
          autoFocus
        />
        {error && (
          <StatusLine testId="gate-error" tone="error" className="text-sm font-medium">
            {error}
          </StatusLine>
        )}
        <JumanButton
          type="submit"
          level="primary"
          disabled={!code}
          loading={loading}
          loadingLabel="جارٍ الدخول…"
        >
          ادخل
        </JumanButton>
        {overlay && onLogout && (
          <JumanButton type="button" level="secondary" onClick={onLogout}>
            سجّل الخروج
          </JumanButton>
        )}
      </form>
      {!overlay && (
        <a
          href="/login"
          className="mt-3 text-center text-sm text-[var(--juman-navy)] no-underline hover:underline focus-visible:underline"
        >
          زائر؟ ادخل من هنا
        </a>
      )}
    </div>
  );
}
