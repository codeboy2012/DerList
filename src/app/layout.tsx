import type { Metadata, Viewport } from 'next';
import { Geist_Mono, Manrope } from 'next/font/google';
import { PREFERENCES_BOOT_SCRIPT } from '@/lib/preferences/local-settings';
import { siteConfig } from '@/lib/site-config';
import { CommandPalette } from '@/components/ui/CommandPalette';
import { ToastProvider } from '@/components/ui/Toast';
import { PreferencesProvider } from '@/components/preferences/PreferencesProvider';
import { SeasonalEffects } from '@/components/preferences/SeasonalEffects';
import '@zakisheriff/liquid-glass/styles.css';
import './globals.css';

const manrope = Manrope({
  variable: '--font-manrope',
  subsets: ['latin'],
  display: 'swap',
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
  display: 'swap',
});

/**
 * Icon URLs are absolute on the public site so installed apps and social
 * previews always read the icons from the canonical domain, even when the app
 * is built behind a proxy. Local development keeps same-origin paths.
 */
const ICON_BASE = process.env.NODE_ENV === 'production' ? 'https://derlist.dpdns.org' : '';

const iconUrl = (path: string) => `${ICON_BASE}${path}`;

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: `${siteConfig.name} — ${siteConfig.tagline}`,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  keywords: [
    'wishlist',
    'personal organizer',
    'collection tracker',
    'product organizer',
    'open source',
    siteConfig.name,
  ],
  authors: [{ name: 'CodeBoy2012' }],
  creator: 'CodeBoy2012',
  publisher: siteConfig.name,
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    locale: siteConfig.locale,
    url: siteConfig.url,
    siteName: siteConfig.name,
    title: `${siteConfig.name} — ${siteConfig.tagline}`,
    description: siteConfig.description,
  },
  twitter: {
    card: 'summary_large_image',
    title: `${siteConfig.name} — ${siteConfig.tagline}`,
    description: siteConfig.description,
  },
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: [
      { url: iconUrl('/icons/icon-192.png'), type: 'image/png', sizes: '192x192' },
      { url: iconUrl('/icons/favicon-16.ico'), sizes: '16x16' },
      { url: iconUrl('/icons/favicon-32.ico'), sizes: '32x32' },
      { url: iconUrl('/icons/favicon-48.ico'), sizes: '48x48' },
      { url: iconUrl('/icons/favicon-64.ico'), sizes: '64x64' },
    ],
    shortcut: iconUrl('/icons/favicon-32.ico'),
    apple: iconUrl('/icons/apple-touch-icon.png'),
  },
  manifest: iconUrl('/manifest.json'),
};

export const viewport: Viewport = {
  themeColor: '#08060f',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      className={`${manrope.variable} ${geistMono.variable} antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Apply stored local preferences before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: PREFERENCES_BOOT_SCRIPT }} />
      </head>
      <body className="bg-background text-foreground flex min-h-screen flex-col font-sans antialiased">
        <PreferencesProvider>
          <ToastProvider>
            <SeasonalEffects />
            <CommandPalette />
            <a
              href="#main-content"
              className="focus:bg-card focus:text-foreground sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-md focus:px-3 focus:py-2 focus:text-sm focus:shadow-lg"
            >
              Skip to main content
            </a>
            {/* Each route-group layout owns the single <main> landmark. */}
            <div id="main-content" tabIndex={-1} className="flex min-h-screen flex-col">
              {children}
            </div>
          </ToastProvider>
        </PreferencesProvider>
      </body>
    </html>
  );
}
