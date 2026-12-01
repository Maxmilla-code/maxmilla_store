// Client-side checks for the sign-in and sign-up forms. They only give quick,
// readable feedback: Better Auth validates everything again on the server, and
// the limits here must match what it enforces (password 8 to 128 characters).
// Pure on purpose, so the form and the tests can both import it.

export type AuthMode = "sign-in" | "sign-up";
export type FieldName = "name" | "email" | "password";

export const limits = {
  name: 80,
  email: 254,
  passwordMin: 8,
  passwordMax: 128,
} as const;

// Deliberately loose: one "@", no spaces, a dot in the domain. Anything the
// server rejects as an email is reported after submit instead.
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The message for a field, or null when the value is fine. */
export function validateField(
  field: FieldName,
  value: string,
  mode: AuthMode,
): string | null {
  switch (field) {
    case "name": {
      const name = value.trim();
      if (!name) return "Enter your name.";
      if (name.length > limits.name)
        return `Use ${limits.name} characters or fewer.`;
      return null;
    }
    case "email": {
      const email = value.trim();
      if (!email) return "Enter your email address.";
      if (email.length > limits.email) return "That email address is too long.";
      if (!emailPattern.test(email))
        return "Enter a valid email address, like name@example.com.";
      return null;
    }
    case "password": {
      if (!value) return "Enter your password.";
      // Sign-in must not hint at the rules: an old password may predate them.
      if (mode === "sign-in") return null;
      if (value.length < limits.passwordMin)
        return `Use at least ${limits.passwordMin} characters.`;
      if (value.length > limits.passwordMax)
        return `Use ${limits.passwordMax} characters or fewer.`;
      return null;
    }
  }
}

export const fieldsFor = (mode: AuthMode): FieldName[] =>
  mode === "sign-up" ? ["name", "email", "password"] : ["email", "password"];
