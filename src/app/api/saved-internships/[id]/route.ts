import { accountInput, currentAccount } from "../../../../lib/auth/account-server.ts";
import { editDecisionSchema, internshipId } from "../../../../lib/saved/saved-internship-validation.ts";
import { missingInternship, savedFields, savedInternships, savedResult, saveUnavailable, updateInternship } from "../../../../lib/saved/saved-internship-store.ts";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { id } = await params;
  if (!internshipId.safeParse(id).success) return missingInternship();
  const account = await currentAccount();
  if (account instanceof Response) return account;
  const { data, error } = await savedInternships(account).select(savedFields)
    .eq("owner_id", account.user.id).eq("id", id).maybeSingle();
  return error ? saveUnavailable() : data ? savedResult(data) : missingInternship();
}

export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params;
  if (!internshipId.safeParse(id).success) return missingInternship();
  const input = await accountInput(request, editDecisionSchema, 40_000);
  if (input instanceof Response) return input;
  const account = await currentAccount();
  if (account instanceof Response) return account;
  return updateInternship(account, { column: "id", value: id }, input, { decision: input.decision });
}
