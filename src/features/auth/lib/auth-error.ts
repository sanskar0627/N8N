type AuthError = {
  code?: string;
  message?: string;
  status?: number;
} | null;

export const getAuthErrorMessage = (error: AuthError) => {
  if (error?.status === 429) {
    return "Too many attempts. Wait a moment and try again.";
  }

  switch (error?.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "That email and password don't match. Check them and try again.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "An account with this email already exists. Log in instead.";
    default:
  }

  if (!error?.status || error.status >= 500) {
    return "Something went wrong on our side. Try again in a moment.";
  }

  return error.message || "Something went wrong. Try again.";
};

export const getOAuthErrorMessage = (code: string | null | undefined) => {
  if (!code) return null;
  if (code === "access_denied") return "Sign-in was cancelled.";
  if (code === "account_not_linked") {
    return "An account with this email already exists. Log in with your password instead.";
  }
  return "We couldn't sign you in with that provider. Try again or use your email.";
};
