import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ThesisRadar — Autonomous VC Sourcing & Stealth Discovery Engine',
  description:
    'Thesis-driven venture sourcing platform combining live GitHub & web signal harvesting, hype filtering, founder pedigree graphs, warm-intro pathing, and pipeline CRM.',
  openGraph: {
    title: 'ThesisRadar — Autonomous VC Sourcing & Stealth Discovery Engine',
    description:
      'Multi-mandate VC sourcing SaaS with live GitHub & website signal harvesting, Skeptic hype-trap filtering, collaborative Pipeline CRM, and IC handoff exports.',
    type: 'website',
    siteName: 'ThesisRadar',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'ThesisRadar — Autonomous VC Sourcing & Stealth Discovery Engine',
    description: 'Turn any venture thesis + live GitHub/web signals into ranked pre-consensus partner meetings.',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,500&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#0E0C0A] text-[#F5EFE6] font-sans antialiased selection:bg-[#E07A5F]/30 selection:text-[#F5EFE6]">
        {children}
      </body>
    </html>
  );
}
