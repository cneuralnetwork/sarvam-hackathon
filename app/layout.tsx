import type { Metadata, Viewport } from 'next';
import { Anek_Devanagari, Gloock, Hanken_Grotesk, Tiro_Devanagari_Hindi } from 'next/font/google';
import type { ReactNode } from 'react';
import { Shell } from '@/components/shell';
import './globals.css';

const gloock = Gloock({ weight: '400', subsets: ['latin'], variable: '--f-gloock' });
const hanken = Hanken_Grotesk({ subsets: ['latin'], variable: '--f-hanken' });
const tiro = Tiro_Devanagari_Hindi({ weight: '400', subsets: ['devanagari'], variable: '--f-tiro' });
const anek = Anek_Devanagari({ subsets: ['devanagari'], variable: '--f-anek' });

export const metadata: Metadata = {
  title: { default: 'Andaaz Se', template: '%s · Andaaz Se' },
  description: 'Learn to cook your mom’s food, from your mom.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0a0a0a' };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={[gloock, hanken, tiro, anek].map((f) => f.variable).join(' ')}>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
