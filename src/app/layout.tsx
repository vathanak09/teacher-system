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
    <html lang="en" suppressHydrationWarning>
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/lxgw-wenkai-screen-webfont@1.1.0/style.css"
        />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/@chinese-fonts/toneoz-pinyin-wenkai/dist/ToneOZ-Pinyin-WenKai-Regular/result.css"
        />
      </head>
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
                  var typoRaw = localStorage.getItem('bsis_app_typography_v1');
                  if (typoRaw) {
                    var typo = JSON.parse(typoRaw);
                    if (typo && typo.cssFamily) {
                      document.documentElement.style.setProperty('--app-font-family-desktop', typo.cssFamily);
                    }
                    if (typo && (typo.mobileCssFamily || typo.cssFamily)) {
                      document.documentElement.style.setProperty('--app-font-family-mobile', typo.mobileCssFamily || typo.cssFamily);
                    }
                    if (typo && typeof typo.fontSizePx === 'number' && typo.fontSizePx >= 12 && typo.fontSizePx <= 22) {
                      document.documentElement.style.setProperty('--app-font-size-desktop', typo.fontSizePx + 'px');
                    }
                    if (typo && typeof typo.uiScalePct === 'number' && typo.uiScalePct >= 80 && typo.uiScalePct <= 125) {
                      document.documentElement.style.setProperty('--app-ui-scale-desktop', (typo.uiScalePct / 100).toFixed(2));
                    }
                    if (typo && typeof typo.iconScalePct === 'number' && typo.iconScalePct >= 80 && typo.iconScalePct <= 140) {
                      document.documentElement.style.setProperty('--app-icon-scale-desktop', (typo.iconScalePct / 100).toFixed(2));
                    }
                    if (typo && typeof typo.mobileFontSizePx === 'number' && typo.mobileFontSizePx >= 12 && typo.mobileFontSizePx <= 22) {
                      document.documentElement.style.setProperty('--app-font-size-mobile', typo.mobileFontSizePx + 'px');
                    }
                    if (typo && typeof typo.mobileUiScalePct === 'number' && typo.mobileUiScalePct >= 80 && typo.mobileUiScalePct <= 125) {
                      document.documentElement.style.setProperty('--app-ui-scale-mobile', (typo.mobileUiScalePct / 100).toFixed(2));
                    }
                    if (typo && typeof typo.mobileIconScalePct === 'number' && typo.mobileIconScalePct >= 80 && typo.mobileIconScalePct <= 140) {
                      document.documentElement.style.setProperty('--app-icon-scale-mobile', (typo.mobileIconScalePct / 100).toFixed(2));
                    }
                    var loadCustomFont = function(fontName, id) {
                      var cleanCustom = String(fontName || '').replace(/["';{}<>]/g, '').trim();
                      if (!cleanCustom) return;
                      var link = document.createElement('link');
                      link.id = id;
                      link.rel = 'stylesheet';
                      link.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(cleanCustom).replace(/%20/g, '+') + ':wght@300;400;500;600;700&display=swap';
                      document.head.appendChild(link);
                    };
                    if (typo && typo.fontKey === 'custom' && typo.customFontName) {
                      loadCustomFont(typo.customFontName, 'bsis-custom-google-font');
                    }
                    if (typo && typo.mobileFontKey === 'custom' && typo.mobileCustomFontName) {
                      loadCustomFont(typo.mobileCustomFontName, 'bsis-custom-google-font-mobile');
                    }
                  }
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
