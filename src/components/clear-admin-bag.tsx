"use client";

import { useEffect, useRef } from "react";

import { clearAdminBag } from "@/app/bag/actions";

// Admins must not keep a bag cookie. Cookies can only be cleared from a Server
// Action, so this runs once when the header detects leftover lines.
export function ClearAdminBag() {
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void clearAdminBag();
  }, []);

  return null;
}
