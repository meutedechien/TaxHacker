import { SettingsPageHeader } from "@/components/settings/page-header"
import { getCurrentUser } from "@/lib/auth"
import { MODELE_DEFAUT } from "@/lib/trie"
import { getSettings } from "@/models/settings"
import { BoutonRelever, BoutonTrier, ChoixDossier, ModeleNom, SousDossiers } from "./choix-dossier"

export default async function DossiersSettingsPage() {
  const user = await getCurrentUser()
  const settings = await getSettings(user.id)
  return (
    <div className="space-y-8">
      <SettingsPageHeader
        title="Dossiers"
        description="Où prendre les tickets à importer, et où ranger les pièces validées. Google Drive, kDrive ou dossier local du HP."
      />
      <section className="space-y-3">
        <ChoixDossier
          code="cloud_entree"
          titre="Dossier d'import"
          aide="Tout ticket ou PDF déposé ici arrive dans « À trier », analysé (vérifié toutes les 5 min)."
          valeur={settings.cloud_entree || ""}
        />
        <SousDossiers coche={settings.cloud_entree_sous === "1"} />
        <BoutonRelever />
      </section>
      <section className="space-y-3">
        <ChoixDossier
          code="cloud_trie"
          titre="Dossier de rangement (Trié)"
          aide="À la validation, la pièce y est copiée renommée, puis retirée du dossier d'import. {annee} = année de la pièce."
          valeur={settings.cloud_trie || ""}
        />
        <ModeleNom valeur={settings.cloud_nom || MODELE_DEFAUT} />
        {settings.cloud_trie && <BoutonTrier />}
      </section>
    </div>
  )
}
