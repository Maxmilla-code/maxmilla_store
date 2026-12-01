"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

// A line that is removed leaves the page, taking its own messages with it. This
// keeps one polite live region above the whole bag so "X removed" is still
// announced (and focus has somewhere to go) when the last line disappears and the
// empty state takes over.

const BagStatusContext = createContext<(message: string) => void>(() => {});

/** The heading that focus returns to after a line is removed. */
export const BAG_TITLE_ID = "bag-title";

export function BagStatus({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState("");

  const announce = useCallback((next: string) => {
    // Clear first so repeating the same sentence is announced again.
    setMessage("");
    setTimeout(() => setMessage(next), 50);
  }, []);

  const value = useMemo(() => announce, [announce]);

  return (
    <BagStatusContext value={value}>
      {children}
      <p role="status" className="sr-only">
        {message}
      </p>
    </BagStatusContext>
  );
}

export const useBagAnnounce = () => useContext(BagStatusContext);

/** Moves focus to the page heading, which exists before and after a removal. */
export function focusBagTitle() {
  document.getElementById(BAG_TITLE_ID)?.focus({ preventScroll: true });
}
