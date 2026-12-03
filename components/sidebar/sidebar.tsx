"use client"

import { useNotification } from "@/app/(app)/context"
import { UploadButton } from "@/components/files/upload-button"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar"
import { UserProfile } from "@/lib/auth"
import config from "@/lib/config"
import {
  ClockArrowUp,
  Coins,
  DatabaseBackup,
  FileText,
  FolderKanban,
  FormInput,
  Gift,
  House,
  Import,
  Sparkles,
  Tags,
  Upload,
  User,
  CreditCard,
  FolderSync,
  Landmark,
  HandCoins,
  Users,
  MessageSquareWarning,
  Wand2,
} from "lucide-react"
import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect } from "react"
import { Blinker } from "./blinker"
import { BasculeNuit } from "./bascule-nuit"
import { Signaler } from "./signaler"
import { IndicateurActif, SidebarMenuItemWithHighlight } from "./sidebar-item"
import { ChoixAsso } from "./choix-asso"
import SidebarUser from "./sidebar-user"

type SidebarApp = {
  id: string
  name: string
  icon: string
}

const settingsItems = [
  { title: "Profil", href: "/settings/profile", icon: User },
  { title: "Réglages IA", href: "/settings/llm", icon: Sparkles },
  { title: "Champs", href: "/settings/fields", icon: FormInput },
  { title: "Catégories", href: "/settings/categories", icon: Tags },
  { title: "Projets", href: "/settings/projects", icon: FolderKanban },
  { title: "Devises", href: "/settings/currencies", icon: Coins },
  { title: "Paiements", href: "/settings/payments", icon: CreditCard },
  { title: "Règles automatiques", href: "/settings/regles", icon: Wand2 },
  { title: "Dossiers", href: "/settings/cloud", icon: FolderSync },
  { title: "Membres", href: "/settings/membres", icon: Users },
  { title: "Sauvegarde et restauration", href: "/settings/backups", icon: DatabaseBackup },
  { title: "Bugs et idées", href: "/settings/retours", icon: MessageSquareWarning },
]

export function AppSidebar({
  profile,
  unsortedFilesCount,
  compteurs = { attente: 0, releves: 0 },
  isSelfHosted,
  apps,
  assos = [],
  assoId,
}: {
  profile: UserProfile
  unsortedFilesCount: number
  compteurs?: { attente: number; releves: number }
  isSelfHosted: boolean
  apps: SidebarApp[]
  assos?: { id: string; nom: string }[]
  assoId?: string
}) {
  const { open, setOpenMobile } = useSidebar()
  const pathname = usePathname()
  const { notification } = useNotification()
  const accountTitle = profile.name || profile.email
  const accountSubtitle = isSelfHosted ? `Version ${config.app.version}` : profile.email

  // Hide sidebar on mobile when clicking an item
  useEffect(() => {
    setOpenMobile(false)
  }, [pathname, setOpenMobile])

  return (
    <>
      <Sidebar variant="inset" collapsible="icon">
        <SidebarHeader>
          {profile.businessLogo ? (
            // logo du profil, en entier quelle que soit sa forme (il contient souvent déjà le nom)
            <Link href="/" className="flex h-14 min-w-0 items-center px-1" title={accountTitle}>
              {/* eslint-disable-next-line @next/next/no-img-element -- taille libre */}
              <img
                src={profile.businessLogo}
                alt={accountTitle}
                className="max-h-full max-w-full object-contain object-left"
              />
            </Link>
          ) : (
            <Link href="/" className="flex min-w-0 items-center gap-2">
              <Image src="/logo/256.png" alt="Logo" className="h-10 w-10 shrink-0 rounded-lg" width={40} height={40} />
              <div className="grid min-w-0 flex-1 text-left leading-tight group-data-[collapsible=icon]:hidden">
                <span className="truncate font-semibold text-base text-black">{accountTitle}</span>
                <span className="truncate text-xs text-muted-foreground">{accountSubtitle}</span>
              </div>
            </Link>
          )}
        </SidebarHeader>
        <SidebarContent className="relative">
          <IndicateurActif />
          <SidebarGroup>
            <UploadButton className="w-full mt-4 mb-2">
              <Upload className="h-4 w-4" />
              {open ? <span>Envoyer</span> : ""}
            </UploadButton>
          </SidebarGroup>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItemWithHighlight href="/dashboard">
                  <SidebarMenuButton asChild>
                    <Link href="/dashboard">
                      <House />
                      <span>Accueil</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItemWithHighlight>

                <SidebarMenuItemWithHighlight href="/transactions">
                  <SidebarMenuButton asChild>
                    <Link href="/transactions">
                      <FileText />
                      <span>Transactions</span>
                      {notification && notification.code === "sidebar.transactions" && notification.message && (
                        <Blinker />
                      )}
                      <span></span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItemWithHighlight>

                <SidebarMenuItemWithHighlight href="/unsorted">
                  <SidebarMenuButton asChild>
                    <Link href="/unsorted">
                      <ClockArrowUp />
                      <span>À trier</span>
                      {unsortedFilesCount > 0 && (
                        <span className="ml-auto rounded-md border border-primary/20 bg-primary/10 px-1.5 py-0.5 text-[10px] leading-none tabular-nums text-primary">
                          {unsortedFilesCount}
                        </span>
                      )}
                      {notification && notification.code === "sidebar.unsorted" && notification.message && <Blinker />}
                      <span></span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItemWithHighlight>

                <SidebarMenuItemWithHighlight href="/remboursements">
                  <SidebarMenuButton asChild>
                    <Link href="/remboursements">
                      <HandCoins />
                      <span>En attente</span>
                      {compteurs.attente > 0 && (
                        <span className="ml-auto rounded-md border border-primary/20 bg-primary/10 px-1.5 py-0.5 text-[10px] leading-none tabular-nums text-primary">
                          {compteurs.attente}
                        </span>
                      )}
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItemWithHighlight>

                <SidebarMenuItemWithHighlight href="/releves">
                  <SidebarMenuButton asChild>
                    <Link href="/releves">
                      <Landmark />
                      <span>Relevés</span>
                      {compteurs.releves > 0 && (
                        <span
                          title="lignes sans pièce"
                          className="ml-auto rounded-md border border-border bg-muted px-1.5 py-0.5 text-[10px] leading-none tabular-nums text-muted-foreground"
                        >
                          {compteurs.releves}
                        </span>
                      )}
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItemWithHighlight>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          {apps.length > 0 && (
            <SidebarGroup>
              <SidebarGroupLabel>Outils</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {apps.map((app) => (
                    <SidebarMenuItemWithHighlight key={app.id} href={`/apps/${app.id}`}>
                      <SidebarMenuButton asChild>
                        <Link href={`/apps/${app.id}`}>
                          <span className="text-base leading-none">{app.icon}</span>
                          <span>{app.name}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItemWithHighlight>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )}

          <SidebarGroup>
            <SidebarGroupLabel>Réglages</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {settingsItems.map((item) => (
                  <SidebarMenuItemWithHighlight key={item.href} href={item.href}>
                    <SidebarMenuButton asChild>
                      <Link href={item.href}>
                        <item.icon />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItemWithHighlight>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarRail />
        <SidebarFooter>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem className="flex items-center gap-2 px-2 py-1 text-sm group-data-[collapsible=icon]:hidden">
                  <BasculeNuit />
                  <span className="text-muted-foreground">Jour / nuit</span>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton asChild>
                    <Link href="/import/csv">
                      <Import />
                      Importer un CSV
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
                {isSelfHosted && (
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild>
                      <Link href="https://vas3k.com/donate/" target="_blank">
                        <Gift />
                        Remercier l’auteur
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )}
                {!open && (
                  <SidebarMenuItem>
                    <SidebarTrigger />
                  </SidebarMenuItem>
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
          {!isSelfHosted && (
            <SidebarGroup>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarUser profile={profile} isSelfHosted={isSelfHosted} />
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )}
          <div className="px-2">
            <Signaler />
          </div>
          <ChoixAsso
            assos={assos}
            assoId={assoId}
            compte={{ nom: accountTitle, image: profile.avatar || `/icone-asso?${assoId}` }}
          />
        </SidebarFooter>
      </Sidebar>
    </>
  )
}
