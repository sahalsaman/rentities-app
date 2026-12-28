"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";

export type PlanAccess = { planName: string | null; modules: string[] | null; businessModules: string[] | null };

const OPEN: PlanAccess = { planName: null, modules: null, businessModules: null };

/**
 * The modules the property's plan includes; null while loading. If they can't be loaded everything shows as open,
 * because the server still refuses what the plan leaves out.
 */
export function usePlanAccess(propertyId?: string | null): PlanAccess | null {
  const [state, setState] = useState<{ id: string; access: PlanAccess } | null>(null);
  const id = propertyId || "";

  useEffect(() => {
    let current = true;
    apiFetch(`/api/subscription/access?propertyId=${encodeURIComponent(id)}`)
      .then((res) => (res.ok ? res.json() : OPEN))
      .catch(() => OPEN)
      .then((access) => current && setState({ id, access }));
    return () => {
      current = false;
    };
  }, [id]);

  return state?.id === id ? state.access : null;
}
