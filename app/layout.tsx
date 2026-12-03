import config from "@/lib/config"
import type { Metadata, Viewport } from "next"
import { cookies } from "next/headers"
import "./globals.css"

export const metadata: Metadata = {
  title: {
    template: "%s | TaxHacker",
    default: config.app.title,
  },
  description: config.app.description,
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
  metadataBase: new URL(config.app.baseURL),
  openGraph: {
    type: "website",
    locale: "en_US",
    url: config.app.baseURL,
    title: config.app.title,
    description: config.app.description,
    siteName: config.app.title,
  },
  twitter: {
    card: "summary_large_image",
    title: config.app.title,
    description: config.app.description,
  },
  robots: {
    index: true,
    follow: true,
  },
}

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const c = await cookies() // style d'essai et mode nuit, voir /style-essai
  const memphis = c.get("th_style")?.value === "memphis"
  const nuit = c.get("th_nuit")?.value === "1"
  return (
    <html lang="fr" data-style={memphis ? "memphis" : undefined} className={nuit ? "dark" : undefined}>
      {memphis && (
        <head>
          {/* eslint-disable-next-line @next/next/no-page-custom-font -- seulement pour l'essai */}
          <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Rubik:wght@400;600;700&display=swap" />
        </head>
      )}
      <body className="min-h-screen bg-white antialiased">{children}</body>
    </html>
  )
}
