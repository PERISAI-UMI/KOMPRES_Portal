import { Suspense } from 'react';
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { NavigationProgress } from '@/components/ui/navigation-progress';
import { Toaster } from '@/components/ui/toaster';
import './globals.css';

const archivo = localFont({
  src: './fonts/archivo-latin.woff2',
  weight: '100 900',
  style: 'normal',
  variable: '--font-archivo',
  display: 'swap',
});

const atkinson = localFont({
  src: [
    { path: './fonts/atkinson-hyperlegible-regular.woff2', weight: '400', style: 'normal' },
    { path: './fonts/atkinson-hyperlegible-bold.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-atkinson',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'Perisai Kompres', template: '%s | Perisai Kompres' },
  description: 'Portal Kompetisi dan Prestasi UKM PERISAI UMI',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6f5f0' },
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
  ],
};

// Skrip sinkron sebelum render pertama agar tidak ada kilatan tema salah (FOUC)
const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('kompres:theme');var m=(t==='light'||t==='dark')?t:'dark';document.documentElement.dataset.theme=m;}catch(e){document.documentElement.dataset.theme='dark';}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="id"
      data-theme="dark"
      suppressHydrationWarning
      className={`${archivo.variable} ${atkinson.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
