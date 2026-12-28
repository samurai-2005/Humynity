import type { Metadata, Viewport } from "next";
import { Fraunces, DM_Sans, JetBrains_Mono, Merriweather, DM_Serif_Display } from "next/font/google";
import "./globals.css";
import AppLayout from "@/components/AppLayout";
import InteractiveMotionProvider from "@/components/InteractiveMotionProvider";
import { AuthProvider } from "@/components/auth/AuthProvider";

const fraunces = Fraunces({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-display",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  style: ["normal", "italic"],
  variable: "--font-body",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-mono",
  display: "swap",
});

const merriweather = Merriweather({
  subsets: ["latin"],
  weight: ["400", "700", "900"],
  variable: "--font-brand-serif",
  display: "swap",
});

const dmSerifDisplay = DM_Serif_Display({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-hero-serif",
  display: "swap",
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
      className={`${fraunces.variable} ${dmSans.variable} ${jetbrainsMono.variable} ${merriweather.variable} ${dmSerifDisplay.variable}`}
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
