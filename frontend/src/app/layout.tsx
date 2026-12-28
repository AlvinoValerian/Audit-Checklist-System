import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Audit Pro",
  description:
    "Platform digitalisasi audit operasional toko dengan validasi GPS real-time, bukti foto, dan dashboard kepatuhan terpusat.",
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-48.png", sizes: "48x48", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#143343",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className="h-full antialiased scroll-smooth"
    >
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(location.pathname!=="/")return;var nav=performance.getEntriesByType&&performance.getEntriesByType("navigation")[0];var isReload=nav?nav.type==="reload":false;if(isReload&&sessionStorage.getItem("landing_nav_scrolled")==="1"){document.documentElement.dataset.landingScrolled="1";if(sessionStorage.getItem("landing_nav_dark")==="1"){document.documentElement.dataset.landingDark="1";}}}catch(e){}})();`,
          }}
        />
        {children}
      </body>
    </html>
  );
}
