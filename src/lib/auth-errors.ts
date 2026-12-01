// Turns a failed Better Auth call into copy a customer can act on. The server's
// own messages are developer English and sometimes reveal too much, so only the
// error code and HTTP status are read, never the message.

import type { AuthMode, FieldName } from "@/lib/auth-validation";

export type AuthFailure = {
  message: string;
  /** Field to move focus to, so the next keystroke fixes the problem. */
  focus?: FieldName;
  /** Show the message under this field instead of above the button. */
  inline?: FieldName;
  /** Offer a link to the other auth page (an account already exists). */
  offerSignIn?: boolean;
};

type RawError = { code?: string; status?: number } | null | undefined;

const generic = {
  "sign-in": "We could not sign you in. Please try again.",
  "sign-up": "We could not create your account. Please try again.",
} as const;

export function describeAuthError(mode: AuthMode, error: RawError): AuthFailure {
  const code = error?.code ?? "";
  const status = error?.status ?? 0;

  // Better Auth rate-limits sign-in and sign-up by IP.
  if (status === 429) {
    return {
      message: "Too many attempts. Wait a few seconds and try again.",
    };
  }

  if (code === "INVALID_EMAIL_OR_PASSWORD" || (mode === "sign-in" && status === 401)) {
    // One message for "no such user" and "wrong password", on purpose.
    return {
      message: "That email and password do not match. Check them and try again.",
      focus: "password",
    };
  }

  if (code.startsWith("USER_ALREADY_EXISTS")) {
    return {
      message: "An account with this email already exists.",
      focus: "email",
      inline: "email",
      offerSignIn: true,
    };
  }

  if (code === "INVALID_EMAIL") {
    return {
      message: "Enter a valid email address, like name@example.com.",
      focus: "email",
      inline: "email",
    };
  }

  if (code === "PASSWORD_TOO_SHORT" || code === "PASSWORD_TOO_LONG") {
    return {
      message:
        code === "PASSWORD_TOO_SHORT"
          ? "Use at least 8 characters."
          : "Use 128 characters or fewer.",
      focus: "password",
      inline: "password",
    };
  }

  if (status >= 500) {
    return { message: "Something went wrong on our side. Please try again." };
  }

  return { message: generic[mode] };
}

/** The request never reached the server (offline, blocked, DNS). */
export const networkFailure: AuthFailure = {
  message: "We could not reach the server. Check your connection and try again.",
};
