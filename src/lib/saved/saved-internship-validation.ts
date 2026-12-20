import { z } from "zod";
import { evidenceStatuses } from "../comparison.ts";
import { MAX_EXPERIENCE_LENGTH } from "../cv/experience.ts";
import { decisionActions } from "../guest-session.ts";
import { dateFields, MAX_POSTING_LENGTH, MAX_POSTING_URL_LENGTH, priorities } from "../postings/posting.ts";
import type { ComparisonRow } from "../comparison.ts";
import type { EditDecisionInput, InternshipSnapshot, SaveInternshipInput } from "./saved-internships.ts";

const postingText = z.string().max(MAX_POSTING_LENGTH);
const evidenceText = z.string().max(MAX_EXPERIENCE_LENGTH).refine(value => Boolean(value.trim()));
const requirementFields = { wording: postingText, priority: z.enum(priorities) };
const evidenceSources = ["Your work", "Team or teammate contribution", "Attribution unclear",
  "Listed skill", "Education or certification", "Learning context"] as const;
const statuses = Object.keys(evidenceStatuses) as Array<ComparisonRow["status"]>;

export const internshipId = z.uuid();
export const roleKeySchema = z.string().regex(/^[a-f0-9]{64}$/u);
const revision = z.int().min(1).max(2_147_483_646);
const decision = z.strictObject({ action: z.enum(decisionActions), reason: z.string().max(3000), question: z.string().max(3000) });
const posting = z.strictObject({
  role: postingText, employer: postingText, deadline: postingText, start: postingText, end: postingText,
  work: postingText, eligibility: postingText, dateConflicts: z.array(z.enum(dateFields)),
  requirements: z.array(z.strictObject(requirementFields)),
  url: z.string().max(MAX_POSTING_URL_LENGTH).pipe(z.url({ protocol: /^https?$/u })).optional(),
});
const comparisonRow = z.strictObject({
  ...requirementFields, status: z.enum(statuses), explanation: evidenceText, question: evidenceText.optional(),
  evidence: z.array(z.strictObject({ wording: evidenceText, section: evidenceText, source: z.enum(evidenceSources) })),
});

export const snapshotSchema: z.ZodType<InternshipSnapshot> = z.strictObject({
  posting, evidence: z.array(comparisonRow), decision: decision.nullable(),
}).refine(snapshot => {
  const requirements = snapshot.posting.requirements.filter(row => row.wording.trim());
  return requirements.length === snapshot.evidence.length && snapshot.evidence.every((row, i) =>
    row.wording === requirements[i].wording && row.priority === requirements[i].priority);
});

export const saveInternshipSchema: z.ZodType<SaveInternshipInput> = z.strictObject({
  accountId: z.uuid(), roleKey: roleKeySchema, revision: revision.nullable(), requestId: z.uuid(), snapshot: snapshotSchema,
});
export const editDecisionSchema: z.ZodType<EditDecisionInput> = z.strictObject({
  revision, requestId: z.uuid(), decision,
});
