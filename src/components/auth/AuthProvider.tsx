"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { getInitials } from "@/components/ui/format";

export type AuthStatus = "loading" | "signed-in" | "signed-out";

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  fullName: string;
  whatsapp: string;
  initials: string;
  createdAt: string;
}

interface Identity {
  userId: string;
  username: string | null;
  isExpert: boolean;
}

interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  /** True once `workers.terms_accepted` is set, i.e. specialist onboarding is complete. */
  isExpert: boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const pathname = usePathname();
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [session, setSession] = useState<Session | null>(null);
  const [identity, setIdentity] = useState<Identity | null>(null);

  useEffect(() => {
    let isMounted = true;

    const applySession = (next: Session | null) => {
      if (!isMounted) return;
      setSession(next);
      setStatus(next ? "signed-in" : "signed-out");
    };

    supabase.auth
      .getSession()
      .then(({ data }) => applySession(data.session))
      .catch((err) => {
        console.error("Auth session check error:", err);
        applySession(null);
      });

    // Keep this callback synchronous: awaiting Supabase calls inside it can deadlock the auth lock.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, next) => applySession(next));

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  const userId = session?.user.id ?? null;
  const currentIdentity = identity && identity.userId === userId ? identity : null;
  const isExpert = currentIdentity?.isExpert ?? false;
  // Onboarding completes inside /expert, so re-check there until the user becomes an expert.
  const recheckKey = !isExpert && pathname?.startsWith("/expert") ? pathname : "";

  useEffect(() => {
    if (!userId) return;
    let isMounted = true;

    const loadIdentity = async () => {
      const [profile, worker] = await Promise.all([
        supabase.from("profiles").select("username").eq("id", userId).maybeSingle(),
        supabase.from("workers").select("terms_accepted").eq("worker_id", userId).maybeSingle(),
      ]);
      if (!isMounted) return;
      setIdentity({
        userId,
        username: profile.data?.username ?? null,
        isExpert: Boolean(worker.data?.terms_accepted),
      });
    };

    loadIdentity().catch((err) => console.error("Identity load error:", err));

    return () => {
      isMounted = false;
    };
  }, [supabase, userId, recheckKey]);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
  }, [supabase]);

  const profileUsername = currentIdentity?.username ?? null;

  const user = useMemo<AuthUser | null>(() => {
    if (!session) return null;
    const authUser = session.user;
    const metadata = authUser.user_metadata || {};
    const email = authUser.email || "";
    const fullName = `${metadata.first_name || ""} ${metadata.last_name || ""}`.trim();
    const username = profileUsername || metadata.username || email.split("@")[0] || "User";
    return {
      id: authUser.id,
      email,
      username,
      fullName,
      whatsapp: metadata.whatsapp || "",
      initials: getInitials(fullName || username),
      createdAt: authUser.created_at,
    };
  }, [session, profileUsername]);

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, isExpert, logout }),
    [status, user, isExpert, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return ctx;
}
