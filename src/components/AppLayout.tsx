"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { getLoginHref, getPostLoginPath } from "@/components/auth/redirect";
import { RoleHeader } from "@/components/layout/RoleHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";

const AUTH_PATHS = ["/login", "/signup"];
const PUBLIC_PATHS = ["/", "/terms"];
const ROLE_AREAS = ["/client", "/worker", "/workspace", "/dashboard"];
/** Server-side redirects only. They skip the guard because their destinations are guarded. */
const REDIRECT_AREAS = ["/buyer", "/expert", "/workplace"];

const isWithin = (pathname: string, areas: string[]) =>
  areas.some((area) => pathname === area || pathname.startsWith(`${area}/`));

/**
 * Global shell and Supabase session guard:
 * - signed-out visitors on a protected route are sent to /login
 * - signed-in visitors on /login or /signup are sent into the app
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const { status } = useAuth();
  const wasSignedIn = useRef(false);

  const isAuthPage = AUTH_PATHS.includes(pathname);
  const isPublicPage = PUBLIC_PATHS.includes(pathname);
  const isRoleArea = isWithin(pathname, ROLE_AREAS);
  const isRedirect = isWithin(pathname, REDIRECT_AREAS);

  useEffect(() => {
    if (status === "signed-in") {
      wasSignedIn.current = true;
      if (isAuthPage) router.replace(getPostLoginPath());
      return;
    }
    if (status !== "signed-out" || isRedirect) return;
    if (isAuthPage || isPublicPage) {
      wasSignedIn.current = false;
    } else {
      // After an explicit sign-out, don't send the next user back to this page.
      router.replace(
        wasSignedIn.current
          ? "/login"
          : getLoginHref(`${window.location.pathname}${window.location.search}`)
      );
    }
  }, [status, pathname, isAuthPage, isPublicPage, isRedirect, router]);

  if (isRedirect) return <>{children}</>;

  if (isAuthPage) {
    // Stay mounted while signed in: the forms may still be finishing their own post-login work.
    return status === "loading" ? <FullPageSpinner /> : <>{children}</>;
  }

  if (!isPublicPage && status !== "signed-in") {
    return <FullPageSpinner />;
  }

  if (isRoleArea) {
    return (
      <div className="min-h-screen w-full flex flex-col overflow-x-clip bg-white text-[#0A0A0A]">
        <RoleHeader />
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col">
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full flex flex-col overflow-x-clip bg-white text-[#0A0A0A]">
      <SiteHeader />
      <main className="flex-1 w-full flex flex-col">{children}</main>
      <SiteFooter />
    </div>
  );
}

function FullPageSpinner() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-white">
      <div className="w-7 h-7 border-2 border-[#00AEEF] border-t-transparent rounded-full animate-spin" />
    </div>
  );
}
