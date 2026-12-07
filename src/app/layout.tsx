import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'BSIS-ប្រេនស្តម',
  description: 'A modern platform for teachers and students.',
  manifest: '/manifest.json',
  icons: {
    icon: '/logo.png',
    shortcut: '/logo.png',
    apple: '/logo.png',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'BSIS-ប្រេនស្តម',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body suppressHydrationWarning>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var b = document.body;
                  if (!b) return;
                  var theme = localStorage.getItem('theme');
                  if (theme === 'dark' || theme === 'light') {
                    b.setAttribute('data-theme', theme);
                  }
                  var color = localStorage.getItem('theme-color') || 'ocean';
                  var style = localStorage.getItem('theme-style') || 'classic';
                  b.classList.add('theme-' + color, 'style-' + style);
                } catch (e) {}
              })();
            `,
          }}
        />
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js').then(
                    function(registration) {
                      console.log('ServiceWorker registration successful');
                    },
                    function(err) {
                      console.log('ServiceWorker registration failed: ', err);
                    }
                  );
                });
              }
            `,
          }}
        />
      </body>
    </html>
  )
}
