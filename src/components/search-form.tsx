"use client";

import Form from "next/form";
import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";

// A plain GET form: submitting navigates to /search?q=..., so the results page
// stays server-rendered and linkable. `next/form` makes that a client-side
// navigation and prefetches the route.
//
// This is a client component, so it must not import from `@/lib/search` (that
// pulls the server-only data layer into the client bundle); the page passes in
// what it needs.
export function SearchForm({
  defaultValue = "",
  maxLength,
  autoFocus = false,
}: {
  defaultValue?: string;
  maxLength: number;
  /** Focus the field on arrival. Only for the empty search page. */
  autoFocus?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  // True once the visitor has typed since their last search.
  const editedRef = useRef(false);

  // The field is uncontrolled. When the URL's query changes (back/forward),
  // follow it, unless the visitor is mid-edit. A submitted search leaves the
  // field as it is, so it keeps focus instead of remounting.
  useEffect(() => {
    const input = inputRef.current;
    if (input && !editedRef.current) input.value = defaultValue;
  }, [defaultValue]);

  return (
    <Form
      action="/search"
      role="search"
      className="flex gap-2"
      onSubmit={() => {
        editedRef.current = false;
      }}
    >
      <label htmlFor="search-q" className="sr-only">
        Search products
      </label>
      <input
        ref={inputRef}
        id="search-q"
        type="search"
        name="q"
        defaultValue={defaultValue}
        placeholder="Search coats, bags, loafers"
        maxLength={maxLength}
        autoComplete="off"
        autoFocus={autoFocus}
        enterKeyHint="search"
        onInput={() => {
          editedRef.current = true;
        }}
        className="field min-w-0 flex-1"
      />
      <SubmitButton />
    </Form>
  );
}

// The old results stay on screen until the new ones arrive, so the button is
// the only sign that a search is running. `aria-disabled` dims it without
// changing its width.
function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      // Fixed minimum width so the label swap does not resize the field.
      className="btn btn-primary min-w-32"
      aria-disabled={pending}
      aria-busy={pending}
    >
      {pending ? "Searching" : "Search"}
    </button>
  );
}
