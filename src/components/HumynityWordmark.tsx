import React from 'react';

interface HumynityWordmarkProps {
  className?: string;
  showDot?: boolean;
}

export function HumynityWordmark({
  className = '',
  showDot = true,
}: HumynityWordmarkProps) {
  return (
    <span
      className={`font-brand-humynity font-brand-serif inline-flex items-baseline select-none normal-case font-bold tracking-[-0.02em] text-[#0A0A0A] ${className}`}
      style={{ fontFamily: "var(--font-brand-serif-ext), var(--font-brand-serif), Georgia, serif" }}
    >
      Humynity
      {showDot && (
        <span className="font-brand-humynity-dot text-[#F5008A] font-black ml-[1px]">.</span>
      )}
    </span>
  );
}
