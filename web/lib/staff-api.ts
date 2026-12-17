// SPDX-License-Identifier: AGPL-3.0-or-later

const API_URL =
  process.env.NEXT_PUBLIC_JUMAN_API_URL ?? "http://localhost:8000";

export type Finding = {
  id: string;
  check_id: string;
  clause_id: string;
  field: "title" | "meta_description" | "body";
  message: string;
  basis: "computed" | "model";
  quote: string;
  suggestion: string | null;
  char_pos: [number, number] | null;
  strength: "rule" | "recommendation" | null;
  strength_label: string | null;
  citation_ar: string | null;
  context_ar: string | null;
  source: {
    source_type: "dga" | "policy" | "adopted_reference";
    doc_id?: string;
    doc_title?: string;
    clause_id?: string;
    clause_text?: string;
    page?: number;
    section?: string;
    rule_id?: string;
    rule_text?: string;
    url?: string;
  } | null;
};

export type UncheckedClause = {
  clause_id?: string;
  rule_id?: string;
  text: string;
  page: number;
  status?: "not_checked" | "partial" | "needs_decision" | "decided";
  scope_notice?: string;
  group_ar?: string;
  // Why a not_checked clause was not checked; the server writes the wording
  reason?: string;
};

export type PolicyStatus = {
  has_policy: boolean;
  is_example?: boolean;
  rule_count?: number;
  message: string;
};

export type ReviewResponse = {
  findings: Finding[];
  unchecked_clauses: UncheckedClause[];
  wording_notice: string | null;
  active_sources_ar: string | null;
  // "off": the model check is switched off on the server; no retry banner
  model_status: "ok" | "failed" | "timeout" | "not_run" | "off" | null;
  policy_status: PolicyStatus;
  skipped_checks: Array<{ check_id: string; name: string; reason: string }>;
  traceability: Record<string, unknown>;
};

type LoginResult =
  // tenantId decides whether text kept from an earlier session may stay on screen
  | { ok: true; tenantId: string }
  | { ok: false; reason: "invalid_code" | "rate_limited" | "network_error" | "server_error" }
  // 403 staff_disabled: the tenant's staff workspace is closed; message comes from the server
  | { ok: false; reason: "disabled"; message: string };

// 401 = session gone (expired, revoked code) -> back to the code gate.
// 403 = tenant's staff workspace closed -> show the server's message.
export type StaffAuthFailure = { status: 401 } | { status: 403; message: string };

const FALLBACK_403_MESSAGE = "حدث خطأ في الخادم";

let authFailureHandler: ((failure: StaffAuthFailure) => void) | null = null;

// The staff page registers one handler; every in-session call reports 401/403 through it.
export function onStaffAuthFailure(handler: (failure: StaffAuthFailure) => void): () => void {
  authFailureHandler = handler;
  return () => {
    if (authFailureHandler === handler) authFailureHandler = null;
  };
}

async function serverMessage(res: Response): Promise<string> {
  try {
    const body = await res.clone().json();
    if (typeof body?.message === "string" && body.message) return body.message;
  } catch {
    // Non-JSON body: fall through to the generic message
  }
  return FALLBACK_403_MESSAGE;
}

async function reportAuthFailure(res: Response): Promise<void> {
  if (res.status === 401) authFailureHandler?.({ status: 401 });
  else if (res.status === 403) authFailureHandler?.({ status: 403, message: await serverMessage(res) });
}

// message is set only on 403, for the gate to show; 401 and network errors show the bare gate
export type ContentType = { id: string; label: string };

export async function staffCheckSession(): Promise<
  { ok: true; tenantId: string; contentTypes: ContentType[] } | { ok: false; message: string | null }
> {
  try {
    const res = await fetch(`${API_URL}/staff/session`, {
      credentials: "include",
    });
    if (res.status === 403) return { ok: false, message: await serverMessage(res) };
    if (!res.ok) return { ok: false, message: null };
    const body = await res.json();
    return { ok: true, tenantId: body.tenant_id, contentTypes: body.content_types ?? [] };
  } catch {
    return { ok: false, message: null };
  }
}

export async function staffLogout(): Promise<void> {
  await fetch(`${API_URL}/staff/logout`, { method: "POST", credentials: "include" });
}

export async function staffLogin(code: string): Promise<LoginResult> {
  try {
    const res = await fetch(`${API_URL}/staff/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ code }),
    });
    if (res.ok) {
      const body = await res.json();
      return { ok: true, tenantId: body.tenant_id };
    }
    if (res.status === 401) return { ok: false, reason: "invalid_code" };
    if (res.status === 403) return { ok: false, reason: "disabled", message: await serverMessage(res) };
    if (res.status === 429) return { ok: false, reason: "rate_limited" };
    return { ok: false, reason: "server_error" };
  } catch {
    return { ok: false, reason: "network_error" };
  }
}

export async function staffReview(payload: {
  title: string;
  meta_description: string;
  body: string;
  keyword: string;
  computed_only: boolean;
}): Promise<ReviewResponse> {
  const res = await fetch(`${API_URL}/staff/review`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  await reportAuthFailure(res);
  if (!res.ok) throw new Error(`Review failed: ${res.status}`);
  return res.json();
}

export type SuggestMetaResponse = {
  title: string;
  meta_description: string;
  computed_findings: Array<{ check_id: string; message: string; field: string }>;
};

export async function staffSuggestMeta(payload: {
  body: string;
  keyword: string | null;
}): Promise<SuggestMetaResponse> {
  const res = await fetch(`${API_URL}/staff/suggest-meta`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  await reportAuthFailure(res);
  if (!res.ok) throw new Error(`Suggest failed: ${res.status}`);
  return res.json();
}

export type DraftResponse = {
  draft: {
    title: string;
    meta_description: string;
    body: string;
    sources: Array<{ index: number; url: string; title: string }>;
    sources_used: boolean;
  };
  sources_notice: string | null;
  review: {
    findings: Array<{
      check_id: string;
      message: string;
      field: string;
      basis: string;
      clause_id?: string;
      quote?: string;
      suggestion?: string;
    }>;
    traceability: Record<string, unknown>;
  };
};

export async function staffDraft(payload: {
  notes: string;
  keyword: string | null;
  content_type?: string | null;
}): Promise<DraftResponse> {
  const res = await fetch(`${API_URL}/staff/draft`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  await reportAuthFailure(res);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Draft failed" }));
    throw new Error(err.error || `Draft failed: ${res.status}`);
  }
  return res.json();
}

export async function staffFindingAction(payload: {
  finding_id: string;
  action: string;
  check_id: string;
  clause_id: string | null;
}): Promise<void> {
  const res = await fetch(`${API_URL}/staff/finding-action`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  await reportAuthFailure(res);
}
