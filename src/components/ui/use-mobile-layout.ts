"use client";

import { useSyncExternalStore } from "react";

export const mobileLayoutQuery = "(width < 48rem)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(mobileLayoutQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function useMobileLayout() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(mobileLayoutQuery).matches, () => false);
}
