"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

/**
 * Light / dark / match-my-device. The choice is saved in this browser (localStorage "theme"),
 * and a tiny script in <head> applies it before the page paints, so there is no flash.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
    </NextThemesProvider>
  );
}
