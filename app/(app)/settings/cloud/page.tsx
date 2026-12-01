import { SettingsPageHeader } from "@/components/settings/page-header"
import { getCurrentUser } from "@/lib/auth"
import { getSettings } from "@/models/settings"
import { ChoixDossier, BoutonRelever } from "./choix-dossier"

export default async function CloudSettingsPage() {
  const user = await getCurrentUser()
  const settings = await getSettings(user.id)
  return (
    <div className="space-y-8">
      <SettingsPageHeader
        title="Dossiers cloud"
        description="Dossier d'entrée : tout ticket déposé dedans arrive dans « À trier », analysé (relevé toutes les 5 min). Dossier Trié : à la validation, la pièce y est rangée renommée et retirée du dossier d'entrée."
      />
      <ChoixDossier code="cloud_entree" titre="Dossier d'entrée (tickets à importer)" valeur={settings.cloud_entree || ""} />
      <BoutonRelever />
      <ChoixDossier code="cloud_trie" titre="Dossier Trié (pièces validées, renommées)" valeur={settings.cloud_trie || ""} />
      <p className="text-sm text-muted-foreground">
        Astuce : écris <code>{"{annee}"}</code> dans le chemin du dossier Trié pour ranger par année, ex.{" "}
        <code>{"tnt:Comptabilitée/{annee}/Trié"}</code>. Un nouveau compte Drive ou kDrive s&apos;ajoute une fois avec Claude.
      </p>
    </div>
  )
}
