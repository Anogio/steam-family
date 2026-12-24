import type { Metadata } from 'next';
import { Familjen_Grotesk, Figtree } from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

const display = Familjen_Grotesk({ subsets: ['latin'], variable: '--font-display' });
const body = Figtree({ subsets: ['latin'], variable: '--font-body' });

export const metadata: Metadata = {
  title: { default: 'Steam Family Library', template: '%s · Steam Family Library' },
  description: 'See every Steam game your family owns, and who plays what.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
