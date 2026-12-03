"use client"

import { FormError } from "@/components/forms/error"
import { SettingsPageHeader } from "@/components/settings/page-header"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { useDownload } from "@/hooks/use-download"
import { useProgress } from "@/hooks/use-progress"
import { Download, Loader2 } from "lucide-react"
import { useActionState } from "react"
import { resetFieldsAndCategoriesAction, resetLLMSettingsAction, restoreBackupAction } from "./actions"

function SettingsSection({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-4 max-w-xl">
      <div className="space-y-1">
        <h3 className="text-lg font-semibold">{title}</h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  )
}

export default function BackupSettingsPage() {
  const [restoreState, restoreBackup, restorePending] = useActionState(restoreBackupAction, null)

  const { isLoading, startProgress, progress } = useProgress({
    onError: (error) => {
      console.error("Backup progress error:", error)
    },
  })

  const { download, isDownloading } = useDownload({
    onError: (error) => {
      console.error("Download error:", error)
    },
  })

  const handleDownload = async () => {
    try {
      const progressId = await startProgress("backup")
      const downloadUrl = `/settings/backups/data?progressId=${progressId || ""}`
      await download(downloadUrl, "comptasso-sauvegarde.zip")
    } catch (error) {
      console.error("Failed to start backup:", error)
    }
  }

  return (
    <div className="space-y-8">
      <SettingsPageHeader
        title="Sauvegarde et restauration"
        description="Télécharge tes données, restaure une sauvegarde ou remets les réglages par défaut."
      />

      <SettingsSection
        title="Télécharger la sauvegarde"
        description="Une archive ZIP de toute l’association ouverte : profil et logo, réglages (dont les règles automatiques), catégories, projets, champs, devises, membres, transactions, relevés bancaires, modèles de facture et toutes les pièces jointes."
      >
        <Button onClick={handleDownload} disabled={isLoading || isDownloading}>
          {isLoading ? (
            progress?.current ? (
              `Archivage ${progress.current}/${progress.total} fichiers`
            ) : (
              "Préparation de la sauvegarde. Ne ferme pas la page…"
            )
          ) : isDownloading ? (
            "Archive prête, téléchargement…"
          ) : (
            <>
              <Download className="mr-2" /> Télécharger l’archive
            </>
          )}
        </Button>
      </SettingsSection>

      <Separator />

      <SettingsSection
        title="Restaurer une sauvegarde"
        description="Remplace toutes les données de l’association ouverte par une archive. Pour la copier ailleurs : crée d’abord une nouvelle association (en bas à gauche) ou installe l’app sur l’autre machine, puis restaure-y l’archive. Les liens des membres changent (leur code reste). Irréversible : fais d’abord une sauvegarde."
      >
        <Card className="flex flex-col gap-2 p-5 bg-red-50 border-red-100 dark:bg-red-950/30 dark:border-red-900/60">
          <form action={restoreBackup}>
            <div className="flex flex-col gap-4">
              <label>
                <input type="file" name="file" required />
              </label>
              <label className="flex flex-row gap-2 items-center">
                <input type="checkbox" name="removeExistingData" required />
                <span className="text-red-500">
                  Je comprends que toutes les données actuelles seront supprimées définitivement
                </span>
              </label>
              <Button type="submit" variant="destructive" disabled={restorePending}>
                {restorePending ? (
                  <>
                    <Loader2 className="animate-spin" /> Restauration… (ça peut prendre un moment)
                  </>
                ) : (
                  "Restaurer une sauvegarde"
                )}
              </Button>
            </div>
          </form>
          {restoreState?.error && <FormError>{restoreState.error}</FormError>}
        </Card>

        {restoreState?.success && (
          <Card className="flex flex-col gap-2 p-5 bg-green-100 dark:bg-green-950/40">
            <h4 className="text-lg font-semibold">Sauvegarde restaurée</h4>
            <p className="text-sm text-muted-foreground">Tu peux continuer. Bilan de l’import :</p>
            <ul className="list-disc list-inside">
              {Object.entries(restoreState.data?.counters || {}).map(([key, value]) => (
                <li key={key}>
                  <span className="font-bold">{key}</span> : {value}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </SettingsSection>

      <Separator />

      <SettingsSection
        title="Réinitialiser les réglages IA"
        description="Remet la consigne principale et les réglages IA par défaut. Seulement si quelque chose est cassé."
      >
        <form action={resetLLMSettingsAction}>
          <Button variant="destructive" type="submit">
            Réinitialiser la consigne principale
          </Button>
        </form>
      </SettingsSection>

      <Separator />

      <SettingsSection
        title="Réinitialiser champs, devises et catégories"
        description="Remet tous les champs, devises et catégories par défaut. Seulement si quelque chose est cassé."
      >
        <form action={resetFieldsAndCategoriesAction}>
          <Button variant="destructive" type="submit">
            Réinitialiser champs, devises et catégories
          </Button>
        </form>
      </SettingsSection>
    </div>
  )
}
