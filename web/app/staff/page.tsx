// SPDX-License-Identifier: AGPL-3.0-or-later
"use client";

import { useEffect, useState } from "react";
import { JumanButton } from "@/components/juman/button";
import { StaffGate } from "@/components/juman/staff-gate";
import { ReviewPanel } from "@/components/juman/review-panel";
import { type ContentType, onStaffAuthFailure, staffCheckSession, staffLogout } from "@/lib/staff-api";

export default function StaffPage() {
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  // Server message to show on the gate after a 403; null after a 401 or logout
  const [gateMessage, setGateMessage] = useState<string | null>(null);
  // Tenant whose workspace is mounted. Non-null keeps the panel (and its text) in memory
  // under the overlay gate after a 401/403. Staff text is never written to storage.
  const [workspaceTenant, setWorkspaceTenant] = useState<string | null>(null);
  // Content types from the server for the active tenant
  const [contentTypes, setContentTypes] = useState<ContentType[]>([]);
  // Bumped to remount ReviewPanel empty when the next login is for another tenant
  const [panelKey, setPanelKey] = useState(0);

  useEffect(() => {
    // Any in-session 401/403 shows the gate; the panel stays mounted underneath.
    // The failed call is not retried: the person presses the button again after logging in.
    const off = onStaffAuthFailure((failure) => {
      setGateMessage(failure.status === 403 ? failure.message : null);
      setAuthenticated(false);
    });
    staffCheckSession().then((result) => {
      if (result.ok) {
        setWorkspaceTenant(result.tenantId);
        setContentTypes(result.contentTypes);
        setAuthenticated(true);
      } else {
        setGateMessage(result.message);
        setAuthenticated(false);
      }
    });
    return off;
  }, []);

  function handleLoginSuccess(tenantId: string) {
    // Kept text belongs to the previous tenant: another tenant's code must not see it
    if (workspaceTenant !== null && workspaceTenant !== tenantId) {
      setPanelKey((k) => k + 1);
    }
    setWorkspaceTenant(tenantId);
    setGateMessage(null);
    setAuthenticated(true);
  }

  async function handleLogout() {
    try {
      await staffLogout();
    } finally {
      // Explicit logout clears the workspace even if the server call fails:
      // unmounting the panel drops its text, so a network error never leaves it on screen
      setWorkspaceTenant(null);
      setGateMessage(null);
      setAuthenticated(false);
    }
  }

  if (authenticated === null) return null;

  if (workspaceTenant === null) {
    return <StaffGate initialError={gateMessage} onSuccess={handleLoginSuccess} />;
  }

  return (
    <>
      <div inert={!authenticated}>
        <div className="flex items-center justify-end border-b border-[var(--juman-line)] bg-[var(--juman-surface)] px-4 py-2">
          <JumanButton level="secondary" size="sm" onClick={handleLogout}>
            سجّل الخروج
          </JumanButton>
        </div>
        <ReviewPanel key={panelKey} contentTypes={contentTypes} />
      </div>
      {!authenticated && (
        // key: a later 401/403 while the gate is open shows that failure's message
        <StaffGate
          key={gateMessage ?? "no-message"}
          overlay
          initialError={gateMessage}
          onSuccess={handleLoginSuccess}
          onLogout={handleLogout}
        />
      )}
    </>
  );
}
