import type { Metadata } from 'next';
import { Spectral, Geologica } from 'next/font/google';
import StoreProvider from './StoreProvider';
import './globals.css';

// The game's two faces: Spectral for every line, Geologica for the interface.
const spectral = Spectral({ variable: '--font-spectral', subsets: ['latin'], weight: ['300', '400', '600'], style: ['normal', 'italic'] });
const geologica = Geologica({ variable: '--font-geologica', subsets: ['latin'], weight: ['300', '400', '500', '600', '700'] });

export const metadata: Metadata = {
  title: 'Disco Elysium — your life',
  description: 'Your life, played as Disco Elysium.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang='en' className={`${spectral.variable} ${geologica.variable}`}>
      <body>
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
