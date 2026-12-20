import { accountInput, accountResponse, currentAccount } from "../../../lib/auth/account-server.ts";
import { internshipId, roleKeySchema, saveInternshipSchema } from "../../../lib/saved/saved-internship-validation.ts";
import { missingInternship, savedFields, savedInternships, saveUnavailable, storedSnapshot, updateInternship } from "../../../lib/saved/saved-internship-store.ts";
import type { SavedInternship, SavedSummary } from "../../../lib/saved/saved-internships.ts";
import { z } from "zod";

function inApplicationOrder<T extends { id: string }>(roles: T[], order: string[]) {
  const rank = new Map(order.map((id, index) => [id, index]));
  return [...roles].sort((a, b) => (rank.get(a.id) ?? order.length) - (rank.get(b.id) ?? order.length));
}

async function readApplicationOrder(account: Exclude<Awaited<ReturnType<typeof currentAccount>>, Response>) {
  return account.client.from("saved_internship_order").select("role_ids").eq("owner_id", account.user.id).maybeSingle();
}

export async function GET(request: Request) {
  const account = await currentAccount();
  if (account instanceof Response) return account;
  const parameters = new URL(request.url).searchParams;
  const key = parameters.get("roleKey");
  if (key !== null) {
    if (!roleKeySchema.safeParse(key).success) return accountResponse(400, { error: "Choose an internship to save." });
    const { data, error } = await savedInternships(account).select("revision")
      .eq("owner_id", account.user.id).eq("role_key", key).maybeSingle();
    return error ? saveUnavailable() : accountResponse(200, { revision: data?.revision ?? null, accountId: account.user.id });
  }
  const left = parameters.get("left");
  const right = parameters.get("right");
  if (left !== null || right !== null) {
    if (!left || !right || left === right || ![left, right].every(id => internshipId.safeParse(id).success)) {
      return accountResponse(400, { error: "Select two different saved internships." });
    }
    const { data, error } = await savedInternships(account).select(savedFields)
      .eq("owner_id", account.user.id).in("id", [left, right]);
    if (error) return saveUnavailable();
    const first = data.find(row => row.id === left);
    const second = data.find(row => row.id === right);
    if (!first || !second) return missingInternship();
    const order = await readApplicationOrder(account);
    if (order.error) return saveUnavailable();
    return accountResponse(200, { internships: inApplicationOrder([storedSnapshot(first), storedSnapshot(second)], order.data?.role_ids ?? []) });
  }

  const { data, error } = await savedInternships(account).select("id,posting,decision,updated_at")
    .eq("owner_id", account.user.id).order("updated_at", { ascending: false }).order("id");
  if (error) return saveUnavailable();
  const internships: SavedSummary[] = data.map(row => {
    const { role, employer, deadline, dateConflicts } = row.posting as SavedInternship["posting"];
    return { id: row.id, posting: { role, employer, deadline, dateConflicts }, decision: row.decision, updatedAt: row.updated_at };
  });
  const order = await readApplicationOrder(account);
  if (order.error) return saveUnavailable();
  return accountResponse(200, { internships: inApplicationOrder(internships, order.data?.role_ids ?? []), email: account.user.email });
}

export async function PATCH(request: Request) {
  const input = await accountInput(request, z.strictObject({ ids: z.tuple([internshipId, internshipId]).refine(ids => ids[0] !== ids[1]) }), 2048);
  if (input instanceof Response) return input;
  const account = await currentAccount();
  if (account instanceof Response) return account;
  const [roles, order] = await Promise.all([
    savedInternships(account).select("id").eq("owner_id", account.user.id).order("updated_at", { ascending: false }).order("id"),
    readApplicationOrder(account),
  ]);
  if (roles.error || order.error) return saveUnavailable();
  const selected = new Set<string>(input.ids);
  if (roles.data.filter(role => selected.has(role.id)).length !== 2) return missingInternship();
  let next = 0;
  const role_ids = inApplicationOrder(roles.data, order.data?.role_ids ?? [])
    .map(({ id }) => selected.has(id) ? input.ids[next++] : id);
  const { error } = await account.client.from("saved_internship_order").upsert({ owner_id: account.user.id, role_ids });
  return error ? saveUnavailable() : accountResponse(200, { saved: true });
}

export async function POST(request: Request) {
  const input = await accountInput(request, saveInternshipSchema, 1_000_000);
  if (input instanceof Response) return input;
  const account = await currentAccount();
  if (account instanceof Response) return account;
  if (account.user.id !== input.accountId) {
    return accountResponse(409, { error: "The signed-in account changed. Return to the comparison to start a new save." });
  }
  const { posting, evidence, decision } = input.snapshot;
  // Re-saving a comparison alone preserves a decision already recorded in the account.
  return updateInternship(account, { column: "role_key", value: input.roleKey }, input,
    { posting, evidence, ...(decision ? { decision } : {}) });
}
