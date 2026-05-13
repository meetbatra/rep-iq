import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
import { ClerkProvider } from '@clerk/nextjs';
import { dark } from '@clerk/themes';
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
            baseTheme: dark,
            variables: {
              colorPrimary: '#69f6b8',
              colorBackground: '#111318',
              colorNeutral: '#2c3037',
              colorDanger: '#f87171',
              colorText: '#f6f6fc',
              colorTextSecondary: '#aaabb0',
              colorTextOnPrimaryBackground: '#002919',
              colorInputText: '#f6f6fc',
              colorInputBackground: '#1d2025',
              borderRadius: '0.75rem',
              fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
            },
            elements: {
              card: 'bg-surface-container-low border border-outline-variant/40',
              formButtonPrimary: 'text-[#002919] hover:opacity-90 transition-opacity',
              socialButtonsBlockButton:
                'border border-slate-500/70 text-on-surface hover:border-slate-400 focus-visible:border-slate-400',
              socialButtonsBlockButtonText: 'text-on-surface',
              formFieldInput: 'text-on-surface',
              footerActionText: 'text-on-surface-variant',
              footerActionLink: 'text-on-surface',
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
