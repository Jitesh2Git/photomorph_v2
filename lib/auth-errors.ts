// Turns Better Auth's error codes into messages for people. Unknown errors get
// a generic message rather than whatever text came back.
const messages: Record<string, string> = {
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
    "An account with this email already exists. Sign in instead.",
  INVALID_EMAIL_OR_PASSWORD: "Wrong email or password.",
  PASSWORD_TOO_SHORT: "Use at least 8 characters.",
  PASSWORD_TOO_LONG: "Use 128 characters or fewer.",
};

export const authErrorMessage = (error: { code?: string; status?: number }) => {
  if (error.code && messages[error.code]) return messages[error.code];
  if (error.status === 429) return "Too many attempts. Wait a minute and try again.";
  return "Something went wrong. Try again.";
};
