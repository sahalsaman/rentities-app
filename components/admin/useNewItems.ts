"use client";

import { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import { isNewSince, newestCreatedAt, NEW_ITEMS_EVENT, type AdminSection } from "@/lib/admin-new-items";

/**
 * Marks an admin list as seen once its records are loaded, and tells which of them were new when the page opened.
 * They stay marked until the admin leaves the page.
 */
export function useNewItems(section: AdminSection, items: { createdAt?: string }[]) {
  // undefined until the server has answered; null when the admin has never opened this list
  const [seenAt, setSeenAt] = useState<string | null | undefined>(undefined);
  const sent = useRef<string | null>(null);
  const newest = newestCreatedAt(items);

  useEffect(() => {
    // The ref also keeps React's double effect run in development from marking the list twice.
    if (!newest || sent.current === newest) return;
    sent.current = newest;
    apiFetch("/api/admin/new-items", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ section, seenAt: newest }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        // Keep the first answer: later ones only cover records added while the page is open.
        setSeenAt((current) => (current === undefined ? data.previousSeenAt : current));
        window.dispatchEvent(new Event(NEW_ITEMS_EVENT));
      })
      .catch(() => {});
  }, [section, newest]);

  return (item: { createdAt?: string }) => seenAt !== undefined && isNewSince(item, seenAt);
}
