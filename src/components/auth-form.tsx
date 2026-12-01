"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useId,
  useRef,
  useState,
  useTransition,
  type FocusEvent,
  type FormEvent,
  type ReactNode,
} from "react";

import { authClient } from "@/lib/auth-client";
import {
  describeAuthError,
  networkFailure,
  type AuthFailure,
} from "@/lib/auth-errors";
import {
  fieldsFor,
  limits,
  validateField,
  type AuthMode,
  type FieldName,
} from "@/lib/auth-validation";
import { authPageHref } from "@/lib/safe-path";

const copy = {
  "sign-in": { submit: "Sign in", pending: "Signing in" },
  "sign-up": { submit: "Create account", pending: "Creating account" },
} as const;

type Errors = Partial<Record<FieldName, string>>;

// One form for both pages. It talks to Better Auth through `authClient`, which
// sets the session cookie, then goes to `next` (already checked by the page
// with `safeNextPath`) and refreshes so server components, such as the header's
// account link, see the new session. The server validates everything again; the
// checks here only give quicker, readable feedback.
//
// Validation: a field is checked when the user leaves it after typing, and again
// on every keystroke once it shows an error, so the message disappears as soon
// as the value is fixed. Submitting checks everything and focuses the first
// problem. Server failures become either a message under the field they belong
// to or a notice above the button (see `describeAuthError`).
//
// The navigation runs in a transition so the pending state ends when it does,
// and the fields are cleared on success: with cacheComponents a visited page
// stays mounted (hidden), and would otherwise keep a stuck button and the typed
// password.
export function AuthForm({ mode, next }: { mode: AuthMode; next: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  // Several auth pages can stay mounted at once, so ids cannot be fixed.
  const id = useId();
  const text = copy[mode];

  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState<AuthFailure | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [navigating, startNavigation] = useTransition();
  const pending = requesting || navigating;
  // Fields the user has typed in; an untouched field is not nagged on blur.
  const dirty = useRef(new Set<FieldName>());

  const fieldId = (field: FieldName) => `${id}-${field}`;
  const errorId = (field: FieldName) => `${id}-${field}-error`;

  const focusField = (field: FieldName, select = false) => {
    const input = formRef.current?.elements.namedItem(field);
    if (input instanceof HTMLInputElement) {
      input.focus();
      if (select) input.select();
    }
  };

  const setFieldError = (field: FieldName, message: string | null) =>
    setErrors((current) => {
      if ((current[field] ?? null) === message) return current;
      const next = { ...current };
      if (message) next[field] = message;
      else delete next[field];
      return next;
    });

  function onChange(field: FieldName, value: string) {
    dirty.current.add(field);
    // Re-check live only while the field is showing a message.
    if (errors[field]) setFieldError(field, validateField(field, value, mode));
  }

  function onBlur(field: FieldName, event: FocusEvent<HTMLInputElement>) {
    if (!dirty.current.has(field) && !errors[field]) return;
    setFieldError(field, validateField(field, event.currentTarget.value, mode));
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const value = (field: FieldName) => String(form.get(field) ?? "");

    setFailure(null);

    const found: Errors = {};
    for (const field of fieldsFor(mode)) {
      const message = validateField(field, value(field), mode);
      if (message) found[field] = message;
    }
    setErrors(found);
    const first = fieldsFor(mode).find((field) => found[field]);
    if (first) {
      focusField(first);
      return;
    }

    const email = value("email").trim();
    const password = value("password");

    setRequesting(true);
    try {
      const { error } =
        mode === "sign-in"
          ? await authClient.signIn.email({ email, password })
          : await authClient.signUp.email({
              name: value("name").trim(),
              email,
              password,
            });

      if (error) {
        showFailure(describeAuthError(mode, error));
        setRequesting(false);
        return;
      }
      formElement.reset();
      dirty.current.clear();
      setShowPassword(false);
      startNavigation(() => {
        router.push(next);
        router.refresh();
      });
      setRequesting(false);
    } catch {
      showFailure(networkFailure);
      setRequesting(false);
    }
  }

  function showFailure(result: AuthFailure) {
    setFailure(result);
    // A message that belongs to a field is shown under it, not above the button.
    if (result.inline) setErrors({ [result.inline]: result.message });
    if (result.focus) focusField(result.focus, result.focus === "password");
  }

  return (
    <form
      ref={formRef}
      // `method="post"` only matters if the form is submitted before hydration:
      // a native GET would put the password in the URL. `noValidate` hands
      // validation to the code above, which words the messages for customers.
      method="post"
      noValidate
      onSubmit={onSubmit}
      aria-busy={pending}
      className="space-y-5"
    >
      {mode === "sign-up" && (
        <Field
          label="Name"
          htmlFor={fieldId("name")}
          errorId={errorId("name")}
          error={errors.name}
        >
          <input
            id={fieldId("name")}
            name="name"
            type="text"
            autoComplete="name"
            maxLength={limits.name}
            readOnly={pending}
            aria-required
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? errorId("name") : undefined}
            onChange={(event) => onChange("name", event.currentTarget.value)}
            onBlur={(event) => onBlur("name", event)}
            className="field"
          />
        </Field>
      )}

      <Field
        label="Email"
        htmlFor={fieldId("email")}
        errorId={errorId("email")}
        error={errors.email}
        extra={
          failure?.offerSignIn && errors.email ? (
            <Link
              href={authPageHref("sign-in", next)}
              className="link text-foreground"
            >
              Sign in instead
            </Link>
          ) : null
        }
      >
        <input
          id={fieldId("email")}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={limits.email}
          readOnly={pending}
          aria-required
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? errorId("email") : undefined}
          onChange={(event) => onChange("email", event.currentTarget.value)}
          onBlur={(event) => onBlur("email", event)}
          className="field"
        />
      </Field>

      <Field
        label="Password"
        htmlFor={fieldId("password")}
        errorId={errorId("password")}
        error={errors.password}
        action={
          <button
            type="button"
            onClick={() => setShowPassword((shown) => !shown)}
            aria-pressed={showPassword}
            aria-controls={fieldId("password")}
            // 44px target without making the label row taller.
            className="text-label link-quiet -my-3.5 inline-flex min-h-11 min-w-11 items-center justify-end uppercase"
          >
            {showPassword ? "Hide" : "Show"}
            <span className="sr-only"> password</span>
          </button>
        }
        hint={
          mode === "sign-up" ? (
            <span id={`${id}-password-hint`}>
              At least {limits.passwordMin} characters.
            </span>
          ) : null
        }
      >
        <input
          id={fieldId("password")}
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
          autoCapitalize="none"
          spellCheck={false}
          maxLength={limits.passwordMax}
          readOnly={pending}
          aria-required
          aria-invalid={Boolean(errors.password)}
          aria-describedby={
            [
              mode === "sign-up" ? `${id}-password-hint` : null,
              errors.password ? errorId("password") : null,
            ]
              .filter(Boolean)
              .join(" ") || undefined
          }
          onChange={(event) => onChange("password", event.currentTarget.value)}
          onBlur={(event) => onBlur("password", event)}
          className="field"
        />
      </Field>

      {/* Always rendered so screen readers announce the notice when it fills. */}
      <div role="alert">
        {failure && !failure.inline ? (
          <p className="border-danger text-danger text-caption border p-4">
            {failure.message}
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        className="btn btn-primary btn-block"
        aria-disabled={pending}
      >
        {pending && <Spinner />}
        {pending ? text.pending : text.submit}
      </button>
      <p role="status" className="sr-only">
        {pending ? `${text.pending}…` : ""}
      </p>
    </form>
  );
}

function Field({
  label,
  htmlFor,
  error,
  errorId,
  hint,
  action,
  extra,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  errorId: string;
  hint?: ReactNode;
  /** Sits on the label row, to the right (the show/hide password toggle). */
  action?: ReactNode;
  /** Shown after the error message (a link out of the problem). */
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-4">
        <label htmlFor={htmlFor} className="text-label block uppercase">
          {label}
        </label>
        {action}
      </div>
      {children}
      {hint && <p className="text-caption text-muted mt-2">{hint}</p>}
      {error && (
        <p id={errorId} className="text-caption text-danger mt-2">
          {error} {extra}
        </p>
      )}
    </div>
  );
}

function Spinner() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className="size-4 animate-spin motion-reduce:animate-none"
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="3"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
