import { withSentryConfig } from "@sentry/nextjs"
import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  images: {
    unoptimized: true, // FIXME: bug on prod, images always empty, investigate later
  },
  serverExternalPackages: ["@prisma/adapter-pg"],
  experimental: {
    serverActions: {
      bodySizeLimit: "256mb",
    },
    // proxy.ts recopie le corps des requêtes : sans ça, coupé à 10 Mo (restauration d'une sauvegarde, gros PDF)
    proxyClientMaxBodySize: "256mb",
  },
}

const isSentryEnabled = process.env.NEXT_PUBLIC_SENTRY_DSN && process.env.SENTRY_ORG && process.env.SENTRY_PROJECT

export default isSentryEnabled
  ? withSentryConfig(nextConfig, {
      silent: !process.env.CI,
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      disableLogger: true,
      widenClientFileUpload: true,
      tunnelRoute: "/monitoring",
    })
  : nextConfig
