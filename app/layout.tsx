import type { Metadata, Viewport } from "next";
import "@fontsource-variable/onest";
import "@fontsource-variable/oswald";
import "./globals.css";
import "@/components/sets.css";
export const metadata: Metadata = {
  title: "TrainLog — дневник тренировок",
  description: "Тренировки, прогресс и питание",
  applicationName: "TrainLog",
  // Let iOS own the status bar. Next's appleWebApp option also emits a style tag.
  other: {
    "mobile-web-app-capable": "yes",
    "apple-mobile-web-app-capable": "yes",
    "apple-mobile-web-app-title": "TrainLog",
  },
  icons: {
    icon: { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    apple: {
      url: "/apple-touch-icon.png",
      sizes: "180x180",
      type: "image/png",
    },
  },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#101113",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ru" suppressHydrationWarning>
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "if(navigator.standalone)document.documentElement.classList.add('ios-standalone');" +
              "try{if(localStorage.theme==='light')document.documentElement.classList.add('light')}catch{}",
          }}
        />
        {children}
      </body>
    </html>
  );
}
