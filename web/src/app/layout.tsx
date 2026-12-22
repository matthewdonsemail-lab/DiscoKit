import type { Metadata, Viewport } from 'next';
import { Spectral, Geologica } from 'next/font/google';
import StoreProvider from './StoreProvider';
import './globals.css';

// The game's two faces: Spectral for every line, Geologica for the interface.
const spectral = Spectral({ variable: '--font-spectral', subsets: ['latin'], weight: ['300', '400', '600'], style: ['normal', 'italic'] });
const geologica = Geologica({ variable: '--font-geologica', subsets: ['latin'], weight: ['300', '400', '500', '600', '700'] });

export const metadata: Metadata = {
  // Where the Open Graph image's address starts (set DISCOKIT_URL when it runs somewhere else).
  metadataBase: new URL(process.env.DISCOKIT_URL ?? 'http://localhost:3000'),
  title: 'DiscoKit',
  description: 'Talk to the 24 skills and the Thought Cabinet of Disco Elysium about your own life.',
};

// On a phone: the whole screen, under the notch and the home bar too, and the keyboard
// takes its room from the page rather than covering the box you're typing in.
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', interactiveWidget: 'resizes-content', themeColor: '#0e0c0b' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang='en' className={`${spectral.variable} ${geologica.variable}`}>
      <body>
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
