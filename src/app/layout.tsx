import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import AppLayout from "@/components/AppLayout";
import InteractiveMotionProvider from "@/components/InteractiveMotionProvider";
import { AuthProvider } from "@/components/auth/AuthProvider";

// Fonts are bundled in src/fonts so builds never depend on reaching Google Fonts.
// Each family has two files, split the way Google serves them: "latin", and "latin-ext" (accented
// letters and the ₹ sign), which the browser only downloads when a page uses those characters.
const fraunces = localFont({
  src: [
    { path: "../fonts/Fraunces-latin.woff2", weight: "100 900", style: "normal" },
    { path: "../fonts/Fraunces-Italic-latin.woff2", weight: "100 900", style: "italic" },
  ],
  variable: "--font-display",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

const frauncesExt = localFont({
  src: [
    { path: "../fonts/Fraunces-latin-ext.woff2", weight: "100 900", style: "normal" },
    { path: "../fonts/Fraunces-Italic-latin-ext.woff2", weight: "100 900", style: "italic" },
  ],
  variable: "--font-display-ext",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

const dmSans = localFont({
  src: [
    { path: "../fonts/DMSans-latin.woff2", weight: "400", style: "normal" },
    { path: "../fonts/DMSans-latin.woff2", weight: "500", style: "normal" },
    { path: "../fonts/DMSans-latin.woff2", weight: "700", style: "normal" },
    { path: "../fonts/DMSans-Italic-latin.woff2", weight: "400", style: "italic" },
    { path: "../fonts/DMSans-Italic-latin.woff2", weight: "500", style: "italic" },
    { path: "../fonts/DMSans-Italic-latin.woff2", weight: "700", style: "italic" },
  ],
  variable: "--font-body",
  display: "swap",
  adjustFontFallback: "Arial",
});

const dmSansExt = localFont({
  src: [
    { path: "../fonts/DMSans-latin-ext.woff2", weight: "400", style: "normal" },
    { path: "../fonts/DMSans-latin-ext.woff2", weight: "500", style: "normal" },
    { path: "../fonts/DMSans-latin-ext.woff2", weight: "700", style: "normal" },
    { path: "../fonts/DMSans-Italic-latin-ext.woff2", weight: "400", style: "italic" },
    { path: "../fonts/DMSans-Italic-latin-ext.woff2", weight: "500", style: "italic" },
    { path: "../fonts/DMSans-Italic-latin-ext.woff2", weight: "700", style: "italic" },
  ],
  variable: "--font-body-ext",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

const jetbrainsMono = localFont({
  src: [
    { path: "../fonts/JetBrainsMono-latin.woff2", weight: "500", style: "normal" },
    { path: "../fonts/JetBrainsMono-latin.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-mono",
  display: "swap",
  adjustFontFallback: "Arial",
});

const jetbrainsMonoExt = localFont({
  src: [
    { path: "../fonts/JetBrainsMono-latin-ext.woff2", weight: "500", style: "normal" },
    { path: "../fonts/JetBrainsMono-latin-ext.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-mono-ext",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

const merriweather = localFont({
  src: [
    { path: "../fonts/Merriweather-latin.woff2", weight: "400", style: "normal" },
    { path: "../fonts/Merriweather-latin.woff2", weight: "700", style: "normal" },
    { path: "../fonts/Merriweather-latin.woff2", weight: "900", style: "normal" },
  ],
  variable: "--font-brand-serif",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

const merriweatherExt = localFont({
  src: [
    { path: "../fonts/Merriweather-latin-ext.woff2", weight: "400", style: "normal" },
    { path: "../fonts/Merriweather-latin-ext.woff2", weight: "700", style: "normal" },
    { path: "../fonts/Merriweather-latin-ext.woff2", weight: "900", style: "normal" },
  ],
  variable: "--font-brand-serif-ext",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

const dmSerifDisplay = localFont({
  src: [
    { path: "../fonts/DMSerifDisplay-latin.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-hero-serif",
  display: "swap",
  adjustFontFallback: "Times New Roman",
});

const dmSerifDisplayExt = localFont({
  src: [
    { path: "../fonts/DMSerifDisplay-latin-ext.woff2", weight: "400", style: "normal" },
  ],
  variable: "--font-hero-serif-ext",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

export const metadata: Metadata = {
  title: "Humynity | Verified Talent & Protected Escrow",
  description: "Frictionless task delegation. Verified human execution with protected payment hold.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={[
        fraunces.variable,
        frauncesExt.variable,
        dmSans.variable,
        dmSansExt.variable,
        jetbrainsMono.variable,
        jetbrainsMonoExt.variable,
        merriweather.variable,
        merriweatherExt.variable,
        dmSerifDisplay.variable,
        dmSerifDisplayExt.variable,
      ].join(" ")}
    >
      <body className="font-sans antialiased text-[#0A0A0A] bg-[#FFFFFF] selection:bg-[#FFF200] selection:text-[#0A0A0A]">
        <AuthProvider>
          <InteractiveMotionProvider>
            <AppLayout>{children}</AppLayout>
          </InteractiveMotionProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
