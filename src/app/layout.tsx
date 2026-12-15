import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, Cairo } from "next/font/google";
import { bootScript } from "@/lib/boot-script";
import "./globals.css";

const latin = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-latin", display: "swap" });
const arabic = Cairo({ subsets: ["arabic", "latin"], variable: "--font-arabic", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL || "http://localhost:3000"),
  title: { default: "Jamrex Miniyeh", template: "%s · Jamrex Miniyeh" },
  description: "Jamrex Miniyeh — cleaning products, car care and shampoo delivered across Akkar.",
  // favicon + apple icon come from src/app/icon.png and src/app/apple-icon.png (Next file convention)
  // paste the code from Google Search Console into GOOGLE_SITE_VERIFICATION in .env (HTML-tag method)
  verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f8fc" },
    { media: "(prefers-color-scheme: dark)", color: "#080e1f" },
  ],
  width: "device-width",
  initialScale: 1,
};

// No headers()/cookies() here: that would force every page to render per request and defeat the page cache.
// lang/dir/theme are set before first paint by bootScript (and kept in sync by <HtmlDirSync />).
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr" className={`${latin.variable} ${arabic.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body className="min-h-dvh antialiased" suppressHydrationWarning>{children}</body>
    </html>
  );
}
