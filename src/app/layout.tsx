import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "@fontsource/anton/latin-400.css";
import "@fontsource-variable/dm-sans";
import Header from "@/components/Header";
import HeaderWrapper from "@/components/HeaderWrapper";

import { ThemeProvider } from "@/components/ThemeProvider";
import "./globals.css";
import "./editorial.css";
import "./nutrition.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
  title: "Beast Tracker",
  description: "Build a training routine, log each set and follow your progress over time.",
  openGraph: {
    title: "Beast Tracker",
    description: "Build a training routine, log each set and follow your progress over time.",
    type: "website",
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Beast Tracker",
  },
};

export const viewport: Viewport = {
  // Was a single hardcoded near-black, which left a dark status bar sitting above a
  // bone-white page in light mode.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f4f1" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0f10" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Logged-out visitors only ever reach the landing page or login, and neither
  // wants the app chrome or the narrow phone-width column.
  const isSignedIn = (await cookies()).has("session_token");

  return (
    <html
      lang="en"
      className="h-full antialiased"
      suppressHydrationWarning
    >
      <body
        className={`min-h-full flex flex-col bg-background text-fg overscroll-none ${
          isSignedIn ? "training-shell" : ""
        }`}
      >
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
          {isSignedIn ? (
            <>
              <a href="#workout-content" className="sr-only focus:not-sr-only">Skip to workout</a>
              <HeaderWrapper><Header /></HeaderWrapper>
              <main id="workout-content" className="frame app-content flex-1">
                {children}
              </main>
            </>
          ) : (
            <main className="flex-1 w-full">{children}</main>
          )}
        </ThemeProvider>
      </body>
    </html>
  );
}
