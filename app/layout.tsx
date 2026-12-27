import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import HardStopBanner from "@/components/hard-stop-banner";
import SiteHeader from "@/components/site-header";
import ThemeProvider from "@/components/theme-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "PhotoMorph", template: "%s · PhotoMorph" },
  description: "An AI image editor that runs on credits.",
};

const RootLayout = ({ children }: LayoutProps<"/">) => {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <SiteHeader />
          <Suspense fallback={null}>
            <HardStopBanner />
          </Suspense>
          <main className="flex-1">{children}</main>
        </ThemeProvider>
      </body>
    </html>
  );
};

export default RootLayout;
