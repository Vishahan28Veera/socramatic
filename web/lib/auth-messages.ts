// Plain-language auth messages. No framework imports, so node --test can run it directly.

type AuthErrorLike = { status?: number; code?: string; message?: string } | null | undefined;

// Codes from @supabase/auth-js ErrorCode.
const CODE_MESSAGES: Record<string, string> = {
  invalid_credentials: "Wrong email or password.",
  user_already_exists: "That email already has an account. Sign in instead.",
  email_exists: "That email already has an account. Sign in instead.",
  weak_password: "Use a password of at least 6 characters.",
};

export function signInErrorMessage(error: AuthErrorLike): string {
  const code = error?.code ?? "";
  const message = (error?.message ?? "").toLowerCase();
  if (CODE_MESSAGES[code]) return CODE_MESSAGES[code];
  if (error?.status === 429 || code.includes("rate_limit") || message.includes("rate limit")) {
    return "Too many attempts. Wait a minute and try again.";
  }
  // Network failures carry no HTTP status.
  if (error?.status === undefined && /fetch|network|failed to/.test(message)) {
    return "Could not reach the sign-in service. Check your connection and try again.";
  }
  return "Could not sign you in. Check your details and try again.";
}
