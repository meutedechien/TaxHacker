import config from "@/lib/config"
import type { Metadata, Viewport } from "next"
import { cookies } from "next/headers"
import "./globals.css"

export const metadata: Metadata = {
  title: {
    template: "%s | Comptasso",
    default: config.app.title,
  },
  description: config.app.description,
  icons: {
    icon: { url: "/icone-ticket.svg", type: "image/svg+xml" },
    shortcut: "/icone-ticket.svg",
    apple: "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
  metadataBase: new URL(config.app.baseURL),
  openGraph: {
    type: "website",
    locale: "fr_CH",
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
  const nuit = (await cookies()).get("th_nuit")?.value === "1" // mode nuit, voir components/sidebar/bascule-nuit.tsx
  return (
    <html lang="fr" className={nuit ? "dark" : undefined}>
      <body className="min-h-screen bg-white antialiased">{children}</body>
    </html>
  )
}
