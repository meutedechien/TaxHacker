import { SettingsPageHeader } from "@/components/settings/page-header"
import { getCurrentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { nomAsso } from "@/lib/associations"
import { Membres } from "./membres"

// adresse publique (Funnel Tailscale) ; MEMBRES_URL pour une autre instance
const BASE = process.env.MEMBRES_URL || "https://homelabhp.tail139af6.ts.net"

export default async function MembresPage() {
  const user = await getCurrentUser()
  const membres = await prisma.membre.findMany({ where: { userId: user.id }, orderBy: { nom: "asc" } })
  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="Membres"
        description="Chaque membre reçoit un lien et un code : il envoie ses tickets depuis son téléphone, même hors de la maison, et voit où en sont ses remboursements. Il ne voit rien d'autre."
      />
      <Membres
        asso={nomAsso(user)}
        membres={membres.map((m) => ({
          id: m.id,
          nom: m.nom,
          actif: m.actif,
          lien: `${BASE}/membre/${m.jeton}`,
          provisoire: m.codeProvisoire,
        }))}
      />
      <p className="text-sm text-muted-foreground">
        Ton espace à toi est protégé par ton mot de passe.{" "}
        <a className="underline" href="/connexion?sortir">
          Se déconnecter
        </a>
      </p>
    </div>
  )
}
