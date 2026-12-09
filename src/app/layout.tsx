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
          href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,400&family=Inter:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#F5F2EB] text-[#1C1B18] font-sans antialiased selection:bg-[#254EDB] selection:text-white">
        <VisitorSessionBootstrap />
        {children}
      </body>
    </html>
  );
}
