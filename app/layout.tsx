import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'TASKVORO Scaffolding | Jobs, hire and inspections',
  description: 'Scaffold quotes, component lists, inspections, hire and off-hire, stock returns and site safety records.',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Scaffolding', statusBarStyle: 'default' },
  icons: { apple: '/icon-192.png', icon: '/favicon.svg', shortcut: '/favicon.svg' },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-AU">
      <body className="antialiased">{children}</body>
    </html>
  );
}
