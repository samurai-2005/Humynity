"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

const CELEBRATION_COLORS = ["#00AEEF", "#FFF200", "#EC008C"];

function isYellowElement(el: HTMLElement): boolean {
  if (el.dataset.accent === "yellow") return true;
  const cls = typeof el.className === "string" ? el.className : "";
  return (
    cls.includes("brand-yellow") ||
    cls.includes("#FFF200") ||
    cls.includes("yellow")
  );
}

function isDisabledControl(el: HTMLElement): boolean {
  if (
    el instanceof HTMLButtonElement ||
    el instanceof HTMLInputElement ||
    el instanceof HTMLSelectElement ||
    el instanceof HTMLTextAreaElement
  ) {
    return el.disabled;
  }
  return el.getAttribute("aria-disabled") === "true";
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  decay: number;
  rotation: number;
  vRot: number;
  shape: "rect" | "circle";
}

function triggerCanvasBurst(originX: number, originY: number) {
  if (typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.position = "fixed";
  canvas.style.inset = "0";
  canvas.style.width = "100vw";
  canvas.style.height = "100vh";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "9998";

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);

  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  document.body.appendChild(canvas);

  const particles: Particle[] = Array.from({ length: 34 }, (_, idx) => {
    const angle = (Math.PI * 2 * idx) / 34 + (Math.random() - 0.5) * 0.35;
    const speed = 2.6 + Math.random() * 5.2;
    return {
      x: originX,
      y: originY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2.2,
      size: 4 + Math.random() * 4,
      color: CELEBRATION_COLORS[idx % CELEBRATION_COLORS.length],
      alpha: 1,
      decay: 0.016 + Math.random() * 0.012,
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.24,
      shape: idx % 3 === 0 ? "circle" : "rect",
    };
  });

  let rafId = 0;
  const step = () => {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    let alive = 0;

    for (const p of particles) {
      if (p.alpha <= 0.01) continue;
      alive += 1;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.14;
      p.vx *= 0.985;
      p.rotation += p.vRot;
      p.alpha -= p.decay;

      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;

      if (p.shape === "circle") {
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, (p.size * 2) / 3);
      }
      ctx.restore();
    }

    if (alive > 0) {
      rafId = window.requestAnimationFrame(step);
    } else {
      window.cancelAnimationFrame(rafId);
      canvas.remove();
    }
  };

  rafId = window.requestAnimationFrame(step);
}

function spawnClickRipple(x: number, y: number, isYellow: boolean) {
  if (typeof window === "undefined") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const ripple = document.createElement("span");
  ripple.className = isYellow
    ? "humynity-click-ripple humynity-click-ripple--yellow"
    : "humynity-click-ripple";
  ripple.style.left = `${x}px`;
  ripple.style.top = `${y}px`;
  document.body.appendChild(ripple);

  const cleanup = () => ripple.remove();
  ripple.addEventListener("animationend", cleanup, { once: true });
  window.setTimeout(cleanup, 650);
}

export default function InteractiveMotionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const celebratedRef = useRef<WeakSet<Element>>(new WeakSet());

  // Click ripple + celebration event listener only (no cursor-tracking hover/tilt/spotlight effects)
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const rawTarget = e.target instanceof HTMLElement ? e.target : null;
      if (!rawTarget) return;
      const btn = rawTarget.closest<HTMLElement>(
        "button:not(:disabled), a.btn-tactile, a[data-interactive='button'], [data-interactive='button']"
      );
      if (btn && !isDisabledControl(btn)) {
        spawnClickRipple(e.clientX, e.clientY, isYellowElement(btn));
      }
    };

    const handleCelebrateEvent = (ev: Event) => {
      const customEv = ev as CustomEvent<{ x?: number; y?: number }>;
      const x = customEv.detail?.x ?? window.innerWidth / 2;
      const y = customEv.detail?.y ?? window.innerHeight * 0.35;
      triggerCanvasBurst(x, y);
    };

    document.addEventListener("click", handleClick, { passive: true });
    window.addEventListener("humynity:celebrate", handleCelebrateEvent);

    return () => {
      document.removeEventListener("click", handleClick);
      window.removeEventListener("humynity:celebrate", handleCelebrateEvent);
    };
  }, []);

  // Safe viewport reveal (always visible at opacity: 1)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const markRevealed = (el: HTMLElement, idx = 0) => {
      if (el.classList.contains("is-revealed")) return;
      const siblingDelay = el.dataset.revealDelay
        ? Number(el.dataset.revealDelay)
        : Math.min((idx % 12) * 40, 320);
      el.style.transitionDelay = `${siblingDelay}ms`;
      el.classList.add("is-revealed");
    };

    const observer =
      !reduced && typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              entries.forEach((entry) => {
                if (entry.isIntersecting) {
                  markRevealed(entry.target as HTMLElement);
                  observer?.unobserve(entry.target);
                }
              });
            },
            { threshold: 0.05, rootMargin: "0px 0px -10px 0px" }
          )
        : null;

    const observeNode = (el: HTMLElement, idx: number) => {
      if (el.classList.contains("is-revealed")) return;
      if (!observer) {
        markRevealed(el, idx);
        return;
      }
      const rect = el.getBoundingClientRect();
      if (rect.top < window.innerHeight * 1.1 && rect.bottom > -50) {
        markRevealed(el, idx);
      } else {
        observer.observe(el);
      }
    };

    document
      .querySelectorAll<HTMLElement>("[data-reveal]")
      .forEach((el, idx) => observeNode(el, idx));

    const mutationObserver = new MutationObserver((mutations) => {
      let idx = 0;
      for (const m of mutations) {
        m.addedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          if (node.matches("[data-reveal]")) {
            observeNode(node, idx++);
          }
          node.querySelectorAll<HTMLElement>("[data-reveal]").forEach((child) => {
            observeNode(child, idx++);
          });
        });
      }
    });

    mutationObserver.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer?.disconnect();
      mutationObserver.disconnect();
    };
  }, [pathname]);

  // Auto celebration micro-burst when a [data-celebrate="true"] element mounts
  useEffect(() => {
    if (typeof window === "undefined") return;

    const fireForNode = (el: Element) => {
      if (celebratedRef.current.has(el)) return;
      celebratedRef.current.add(el);
      const rect = el.getBoundingClientRect();
      const x = rect.width > 0 ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const y = rect.height > 0 ? rect.top + Math.min(rect.height * 0.35, 180) : window.innerHeight * 0.35;
      triggerCanvasBurst(x, y);
    };

    document.querySelectorAll('[data-celebrate="true"]').forEach(fireForNode);

    const mutationObserver = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          if (node.matches('[data-celebrate="true"]')) {
            fireForNode(node);
          }
          node.querySelectorAll('[data-celebrate="true"]').forEach(fireForNode);
        });
      }
    });

    mutationObserver.observe(document.body, { childList: true, subtree: true });
    return () => mutationObserver.disconnect();
  }, [pathname]);

  return <>{children}</>;
}
