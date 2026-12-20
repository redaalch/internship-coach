import { z } from "zod";
import { accountClient, accountInput, accountResponse, currentAccount, sameAccountOrigin } from "../../../lib/auth/account-server.ts";

const credentials = z.strictObject({
  mode: z.enum(["sign-in", "sign-up"]),
  email: z.email().max(254),
  password: z.string().min(1).max(128),
});

export async function GET() {
  const account = await currentAccount();
  return account instanceof Response ? account : accountResponse(200, { email: account.user.email });
}

export async function POST(request: Request) {
  const input = await accountInput(request, credentials, 4096);
  if (input instanceof Response) return input;
  const { mode, email, password } = input;
  if (mode === "sign-up" && password.length < 8) {
    return accountResponse(400, { error: "Use at least eight characters for your password." });
  }
  try {
    const client = await accountClient();
    if (!client) return accountResponse(503, { error: "Accounts are unavailable right now." });
    const { data, error } = mode === "sign-in"
      ? await client.auth.signInWithPassword({ email, password })
      : await client.auth.signUp({ email, password });
    if (error) {
      if (error.status === 429) return accountResponse(429, { error: "Too many attempts. Wait a moment and try again." });
      if (!error.status || error.status >= 500) return accountResponse(503, { error: "Accounts are unavailable right now." });
      return accountResponse(400, { error: mode === "sign-in"
        ? "Check your email and password and try again."
        : "We couldn’t create an account with those details. Try signing in or use a different email." });
    }
    return data.session ? accountResponse(200, { email: data.user?.email })
      : accountResponse(202, { confirmationRequired: true });
  } catch {
    return accountResponse(503, { error: "Accounts are unavailable right now." });
  }
}

export async function DELETE(request: Request) {
  if (!sameAccountOrigin(request)) return accountResponse(403, { error: "This request must come from Internship Coach." });
  try {
    const client = await accountClient();
    if (!client) return accountResponse(503, { error: "Accounts are unavailable right now." });
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error && error.name !== "AuthSessionMissingError") return accountResponse(503, { error: "We couldn’t sign you out. Try again." });
    return accountResponse(200);
  } catch {
    return accountResponse(503, { error: "We couldn’t sign you out. Try again." });
  }
}
