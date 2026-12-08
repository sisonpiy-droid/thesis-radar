import type { Metadata } from 'next';
import './globals.css';
import { VisitorSessionBootstrap } from '@/components/VisitorSessionBootstrap';

export const metadata: Metadata = {
  title: 'ThesisRadar — Institutional VC Research & Investment Thesis Platform',
  description:
    'Turn any market question into an IC-defensible thesis with 7 specialized agents, deterministic financial math, traceable evidence, and an independent thesis reviewer.',
  openGraph: {
    title: 'ThesisRadar — Institutional VC Research & Investment Thesis Platform',
    description:
      'Autonomous VC research platform with live 7-agent investigation, deterministic TAM/unit-economics/MOIC math, epistemic evidence tracking, and side-by-side thesis comparison.',
    type: 'website',
    siteName: 'ThesisRadar',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ThesisRadar — Institutional VC Research & Investment Thesis Platform',
    description:
      'Investigate any industry with 7 specialized agents, deterministic financial math, traceable evidence, and an independent thesis critic.',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#FAF9F6] text-[#111318] font-sans antialiased selection:bg-[#1D4ED8] selection:text-white">
        <VisitorSessionBootstrap />
        {children}
      </body>
    </html>
  );
}
