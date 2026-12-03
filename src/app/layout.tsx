import type { Metadata } from 'next';
import { Instrument_Sans, Martian_Mono } from 'next/font/google';
import './globals.css';

const instrument = Instrument_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-instrument',
  display: 'swap',
});

const martian = Martian_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-martian',
  display: 'swap',
});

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
    <html lang="en" className={`${instrument.variable} ${martian.variable}`}>
      <body className="min-h-screen bg-[#E4EAE7] text-[#14171A] font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
