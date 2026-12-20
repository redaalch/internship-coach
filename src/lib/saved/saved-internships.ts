import type { ComparisonRow } from "../comparison.ts";
import type { PostingDraft, RoleDecision } from "../guest-session.ts";
import type { PostingReview, PostingSource } from "../postings/posting.ts";

export type InternshipSnapshot = {
  posting: PostingReview & { url?: string };
  evidence: ComparisonRow[];
  decision: RoleDecision | null;
};

export type SavedInternship = InternshipSnapshot & {
  id: string;
  revision: number;
  updatedAt: string;
};

export type SavedSummary = Pick<SavedInternship, "id" | "decision" | "updatedAt"> & {
  posting: Pick<PostingReview, "role" | "employer" | "deadline" | "dateConflicts">;
};

export type SaveInternshipInput = {
  accountId: string;
  roleKey: string;
  revision: number | null;
  requestId: string;
  snapshot: InternshipSnapshot;
};

export type EditDecisionInput = { revision: number; requestId: string; decision: RoleDecision };

export function internshipSnapshot(draft: PostingDraft, evidence: ComparisonRow[]): InternshipSnapshot | undefined {
  if (!draft.confirmed) return;
  const { role, employer, deadline, start, end, work, eligibility, requirements, dateConflicts } = draft.confirmed;
  const decision = draft.decision;
  return {
    posting: {
      role, employer, deadline, start, end, work, eligibility, dateConflicts: [...dateConflicts],
      requirements: requirements.map(({ wording, priority }) => ({ wording, priority })),
      ...(draft.source.url ? { url: draft.source.url } : {}),
    },
    evidence: evidence.map(({ wording, priority, status, evidence, explanation, question }) => ({
      wording, priority, status, explanation, ...(question ? { question } : {}),
      evidence: evidence.map(({ wording, section, source }) => ({ wording, section, source })),
    })),
    decision: decision ? { action: decision.action, reason: decision.reason, question: decision.question } : null,
  };
}

export async function internshipKey(source: PostingSource) {
  let identity = "text:" + source.text.trim().replace(/\r\n?/gu, "\n");
  if (source.url) {
    const url = new URL(source.url);
    url.hash = "";
    identity = "url:" + url.href;
  }
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identity));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
