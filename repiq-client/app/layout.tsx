import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
import { ClerkProvider } from '@clerk/nextjs';
import './globals.css';
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: 'RepIQ',
  description: 'RepIQ',
};

import { TooltipProvider } from "@/components/ui/tooltip";

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={cn("font-sans dark")}
      style={
        {
          '--font-sans': 'Inter, Geist, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
          '--font-body-family': 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
          '--font-headline-family': 'Manrope, Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
        } as CSSProperties
      }
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1"
        />
      </head>
      <body className="bg-background text-foreground font-body antialiased min-h-screen">
        <ClerkProvider
          appearance={{
            variables: {
              colorPrimary: '#69f6b8',
              colorPrimaryForeground: '#002919',
              colorBackground: '#111318',
              colorForeground: '#f6f6fc',
              colorInput: '#1d2025',
              colorInputForeground: '#f6f6fc',
              colorMuted: '#171a1f',
              colorMutedForeground: '#aaabb0',
              colorBorder: '#46484d',
              colorRing: '#69f6b8',
              colorDanger: '#f87171',
              borderRadius: '0.75rem',
              fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
            },
            captcha: {
              theme: 'dark',
            },
          }}
        >
          <TooltipProvider>{children}</TooltipProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
