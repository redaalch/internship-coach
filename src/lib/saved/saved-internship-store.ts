import { accountResponse, currentAccount } from "../auth/account-server.ts";
import type { InternshipSnapshot, SavedInternship } from "./saved-internships.ts";

type Account = Exclude<Awaited<ReturnType<typeof currentAccount>>, Response>;
type StoredInternship = InternshipSnapshot & {
  id: string;
  revision: number;
  last_request_id: string;
  updated_at: string;
};

export const savedFields = "id,posting,evidence,decision,revision,last_request_id,updated_at";
export const saveUnavailable = () => accountResponse(503, { error: "We couldn’t reach your saved internships. Try again." });
export const missingInternship = () => accountResponse(404, { error: "This internship isn’t in your saved list." });
export const changedInternship = () => accountResponse(409, { error: "This internship has a newer saved version. Reopen it before trying again." });

export function savedInternships({ client }: Account) {
  return client.from("saved_internships");
}

export function storedSnapshot(row: StoredInternship): SavedInternship {
  const { id, posting, evidence, decision, revision, updated_at } = row;
  return { id, posting, evidence, decision, revision, updatedAt: updated_at };
}

export function savedResult(row: StoredInternship, status = 200) {
  return accountResponse(status, { internship: storedSnapshot(row) });
}

export async function updateInternship(account: Account, match: { column: "id" | "role_key"; value: string },
  input: { revision: number | null; requestId: string }, changes: Partial<InternshipSnapshot>) {
  const { user } = account;
  if (input.revision === null) {
    const { data, error } = await savedInternships(account).insert({
      ...changes, owner_id: user.id, role_key: match.value, last_request_id: input.requestId,
    }).select(savedFields).single();
    if (data) return savedResult(data, 201);
    if (error?.code !== "23505") return saveUnavailable();
  } else {
    const { data, error } = await savedInternships(account).update({
      ...changes, revision: input.revision + 1, last_request_id: input.requestId, updated_at: new Date().toISOString(),
    }).eq("owner_id", user.id).eq(match.column, match.value).eq("revision", input.revision).select(savedFields).maybeSingle();
    if (data) return savedResult(data);
    if (error) return saveUnavailable();
  }

  // A committed request can lose its response. A replay returns that row without changing it again.
  const { data, error } = await savedInternships(account).select(savedFields)
    .eq("owner_id", user.id).eq(match.column, match.value).maybeSingle();
  if (error) return saveUnavailable();
  if (!data) return missingInternship();
  return data.last_request_id === input.requestId ? savedResult(data) : changedInternship();
}
