"use client";

import Link from "next/link";
import type { ButtonHTMLAttributes, MouseEvent } from "react";

const MAX_MAGNETIC_PX = 4;

function canUseMagnetic(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  return window.matchMedia("(pointer: fine)").matches;
}

export function getMagneticHandlers<T extends HTMLElement>() {
  return {
    onMouseMove(e: MouseEvent<T>) {
      if (!canUseMagnetic()) return;
      const el = e.currentTarget;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dx = (e.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
      const dy = (e.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
      const tx = Math.max(-MAX_MAGNETIC_PX, Math.min(MAX_MAGNETIC_PX, dx * MAX_MAGNETIC_PX));
      const ty = Math.max(-MAX_MAGNETIC_PX, Math.min(MAX_MAGNETIC_PX, dy * MAX_MAGNETIC_PX));
      const scale = e.buttons & 1 ? 0.97 : 1.04;
      el.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0) scale(${scale})`;
    },
    onMouseLeave(e: MouseEvent<T>) {
      e.currentTarget.style.transform = "";
    },
    onMouseDown(e: MouseEvent<T>) {
      if (!canUseMagnetic()) return;
      const el = e.currentTarget;
      const current = el.style.transform.replace(/scale\([^)]*\)/, "scale(0.97)");
      el.style.transform = current.includes("scale(") ? current : "scale(0.97)";
    },
    onMouseUp(e: MouseEvent<T>) {
      if (!canUseMagnetic()) return;
      const el = e.currentTarget;
      const current = el.style.transform.replace(/scale\([^)]*\)/, "scale(1.04)");
      el.style.transform = current;
    },
  };
}

interface MagneticLinkProps {
  href: string;
  className?: string;
  children: React.ReactNode;
}

export function MagneticLink({ href, className, children }: MagneticLinkProps) {
  const handlers = getMagneticHandlers<HTMLAnchorElement>();

  return (
    <Link
      href={href}
      data-interactive="button"
      {...handlers}
      className={className}
    >
      {children}
    </Link>
  );
}

export function MagneticButton({
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  const handlers = getMagneticHandlers<HTMLButtonElement>();

  return (
    <button
      data-interactive="button"
      {...handlers}
      className={className}
      {...props}
    >
      {children}
    </button>
  );
}
