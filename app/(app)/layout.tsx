import { prisma } from "@/lib/db"
import { SubscriptionExpired } from "@/components/auth/subscription-expired"
import ScreenDropArea from "@/components/files/screen-drop-area"
import MobileMenu from "@/components/sidebar/mobile-menu"
import { AppSidebar } from "@/components/sidebar/sidebar"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { Toaster } from "@/components/ui/sonner"
import { NouvelleVersion } from "@/components/nouvelle-version"
import { getCurrentUser, isSubscriptionExpired } from "@/lib/auth"
import config from "@/lib/config"
import { listerAssos, nomAsso } from "@/lib/associations"
import { getSelfHostedUser } from "@/models/users"
import { getApps } from "@/app/(app)/apps/common"
import { getUnsortedFilesCount } from "@/models/files"
import type { Metadata, Viewport } from "next"
import "../globals.css"
import { NotificationProvider } from "./context"

// onglet : « Transactions · Tambour ni Trompette », icône aux initiales de l'association ouverte
export async function generateMetadata(): Promise<Metadata> {
  const u = await getSelfHostedUser()
  const nom = u ? nomAsso(u) : config.app.title
  return {
    title: { template: `%s · ${nom}`, default: `Comptabilité · ${nom}` },
    description: config.app.description,
    icons: { icon: { url: "/icone-ticket.svg", type: "image/svg+xml" }, apple: "/apple-touch-icon.png" },
    manifest: "/site.webmanifest",
  }
}

export const viewport: Viewport = {
  themeColor: "#ffffff",
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser()
  const [unsortedFilesCount, apps, assos, nbAttente, nbAPointer] = await Promise.all([
    getUnsortedFilesCount(user.id),
    getApps(),
    listerAssos(),
    prisma.transaction.count({
      where: { userId: user.id, OR: [{ enAttente: true }, { aRembourser: true, rembourseLe: null }] },
    }),
    prisma.ligneBancaire.count({ where: { userId: user.id, transactionId: null } }),
  ])

  const userProfile = {
    id: user.id,
    name: user.name || "",
    email: user.email,
    avatar: user.avatar ? user.avatar + "?" + user.id : undefined,
    businessLogo: user.businessLogo || undefined,
    membershipPlan: user.membershipPlan || "unlimited",
    storageUsed: user.storageUsed || 0,
    storageLimit: user.storageLimit || -1,
    aiBalance: user.aiBalance || 0,
  }

  return (
    <NotificationProvider>
      <ScreenDropArea>
        <SidebarProvider>
          <MobileMenu unsortedFilesCount={unsortedFilesCount} />
          <AppSidebar
            profile={userProfile}
            unsortedFilesCount={unsortedFilesCount}
            compteurs={{ attente: nbAttente, releves: nbAPointer }}
            isSelfHosted={config.selfHosted.isEnabled}
            assos={assos.map((a) => ({ id: a.id, nom: nomAsso(a) }))}
            assoId={user.id}
            apps={apps.map((app) => ({
              id: app.id,
              name: app.manifest.name,
              icon: app.manifest.icon,
            }))}
          />
          <SidebarInset className="w-full h-full mt-[60px] md:mt-0 overflow-auto">
            {isSubscriptionExpired(user) && <SubscriptionExpired />}
            {children}
          </SidebarInset>
        </SidebarProvider>
        <Toaster />
        <NouvelleVersion />
      </ScreenDropArea>
    </NotificationProvider>
  )
}

export const dynamic = "force-dynamic"
