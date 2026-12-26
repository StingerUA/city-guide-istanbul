import type { Metadata, Viewport } from 'next';
import {headers} from 'next/headers';
import './globals.css';
import './tourist-design.css';
import './theme-modern.css';
import './worship.css';
import './motion.css';
import './responsive.css';
import './hero.css';
import './weather-scene.css';
import './guest.css';
import './onboarding.css';
import './lale.css';
import './qr.css';
import './walk.css';
import './now.css';
import './weather-page.css';
import './taxi.css';
export const metadata: Metadata = { title: 'City Guide · İstanbul', description: 'İstanbul için şehir rehberi ve iş ortağı paneli. Русский · Türkçe · English.', manifest: '/manifest.webmanifest', icons: { icon: '/favicon.svg?v=2', shortcut: '/favicon.svg?v=2' }, appleWebApp: { capable: true, title: 'City Guide', statusBarStyle: 'default' } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#c93270' };
export default async function RootLayout({ children }: {children: React.ReactNode}) {
  // The worker issues a fresh CSP nonce per request (x-nonce); every script tag must carry it.
  const nonce=(await headers()).get('x-nonce')??undefined;
  return <html lang="tr" data-mode="light" suppressHydrationWarning><head><script src="/theme-init.js" nonce={nonce}></script></head><body>{children}</body></html>;
}
