import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { Bricolage_Grotesque } from 'next/font/google';
import { SITE_NAME, SITE_TAGLINE, SITE_URL } from '@/lib/site';
import './globals.css';

// next/font downloads at build time and self-hosts the files.
const body = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['500', '700'],
  display: 'swap',
  variable: '--font-body',
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
  description: SITE_TAGLINE,
  openGraph: { siteName: SITE_NAME, type: 'website' },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover', // lets env(safe-area-inset-*) work under the notch
  interactiveWidget: 'resizes-content',
  // matches the header background in each scheme, so the status bar blends in
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f4f1e8' },
    { media: '(prefers-color-scheme: dark)', color: '#151813' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={body.variable}>
      <body>
        <header className="site-header">
          <Link href="/">{SITE_NAME}</Link>
          <Link href="/about" className="quiet">
            About
          </Link>
        </header>
        {children}
      </body>
    </html>
  );
}
