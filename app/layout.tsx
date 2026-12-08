import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { InitialSplash } from "@/components/brand/initial-splash";
import { BRAND_ASSETS } from "@/lib/brand/assets";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "WAQT — Make Every Moment Count",
  description:
    "AI-powered Personal Operating System for time, tasks, study, projects, notes, finance, wellness, travel, and life.",
  icons: {
    icon: BRAND_ASSETS.waqtFaviconUrl,
    shortcut: BRAND_ASSETS.waqtFaviconUrl,
    apple: BRAND_ASSETS.waqtAppleIconUrl,
  },
  openGraph: {
    title: "WAQT — Make Every Moment Count",
    description:
      "AI-powered Personal Operating System for time, tasks, study, projects, notes, finance, wellness, travel, and life.",
    images: [{ url: BRAND_ASSETS.waqtLogoUrl }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} font-sans antialiased bg-[var(--bg-canvas)] text-[var(--text-primary)]`}
      >
        <ThemeProvider>
          <InitialSplash />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
