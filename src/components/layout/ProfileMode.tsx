"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import type { WorkplaceRole } from "@/components/workplace/types";

/** Which role the profile menu speaks to. "neutral" shows account links only. */
export type ProfileMode = "neutral" | "buyer" | "expert";

const BUYER_AREAS = ["/buyer", "/client"];
const EXPERT_AREAS = ["/expert", "/worker"];

/** True when the path is one of the areas or a page below it. */
export const isWithin = (pathname: string, areas: string[]) =>
  areas.some((area) => pathname === area || pathname.startsWith(`${area}/`));

interface WorkplaceRoleState {
  role: WorkplaceRole | null;
  setRole: (role: WorkplaceRole | null) => void;
}

const WorkplaceRoleContext = createContext<WorkplaceRoleState | null>(null);

export function ProfileModeProvider({ children }: { children: React.ReactNode }) {
  const [role, setRole] = useState<WorkplaceRole | null>(null);
  const value = useMemo(() => ({ role, setRole }), [role]);
  return <WorkplaceRoleContext.Provider value={value}>{children}</WorkplaceRoleContext.Provider>;
}

function useWorkplaceRoleState(): WorkplaceRoleState {
  const state = useContext(WorkplaceRoleContext);
  if (!state) throw new Error("Profile mode hooks must be used inside <ProfileModeProvider>");
  return state;
}

/** Called by the workplace, because only that page knows which side of the task the viewer is on. */
export function useReportWorkplaceRole(role: WorkplaceRole | null) {
  const { setRole } = useWorkplaceRoleState();
  useEffect(() => {
    setRole(role);
    return () => setRole(null);
  }, [role, setRole]);
}

export function useProfileMode(): ProfileMode {
  const pathname = usePathname() || "/";
  const { isExpert } = useAuth();
  const { role } = useWorkplaceRoleState();

  if (isWithin(pathname, BUYER_AREAS)) return "buyer";
  if (isWithin(pathname, EXPERT_AREAS)) return isExpert ? "expert" : "neutral";
  if (isWithin(pathname, ["/workplace"]) && role) return role === "client" ? "buyer" : "expert";
  return "neutral";
}
