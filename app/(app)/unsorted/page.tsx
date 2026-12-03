import { BoutonRelever } from "@/app/(app)/settings/cloud/choix-dossier"
import { FilePreview } from "@/components/files/preview"
import { UploadButton } from "@/components/files/upload-button"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { AnalyzeAllButton } from "@/components/unsorted/analyze-all-button"
import { AnalyzeConcurrencyBadge } from "@/components/unsorted/analyze-concurrency-badge"
import AnalyzeForm from "@/components/unsorted/analyze-form"
import { getCurrentUser } from "@/lib/auth"
import config from "@/lib/config"
import { getCategories } from "@/models/categories"
import { getCurrencies } from "@/models/currencies"
import { getFields } from "@/models/fields"
import { getUnsortedFiles } from "@/models/files"
import { getProjects } from "@/models/projects"
import { getAnalyzeConcurrency, getSettings } from "@/models/settings"
import { FileText, PartyPopper, Settings, Upload } from "lucide-react"
import { Metadata } from "next"
import Link from "next/link"

export const metadata: Metadata = {
  title: "À trier",
  description: "Analyser les fichiers à trier",
}

export default async function UnsortedPage() {
  const user = await getCurrentUser()
  const files = await getUnsortedFiles(user.id)
  const categories = await getCategories(user.id)
  const projects = await getProjects(user.id)
  const currencies = await getCurrencies(user.id)
  const fields = await getFields(user.id)
  const settings = await getSettings(user.id)
  const analyzeConcurrency = getAnalyzeConcurrency(settings)

  return (
    <>
      <header className="flex items-center justify-between">
        <h2 className="text-3xl font-bold tracking-tight">{files.length} fichier{files.length > 1 ? "s" : ""} à trier</h2>
        <div className="flex items-center gap-3">
          <AnalyzeConcurrencyBadge />
          {files.length > 1 && <AnalyzeAllButton />}
        </div>
      </header>

      {config.selfHosted.isEnabled &&
        !settings.openai_api_key &&
        !settings.google_api_key &&
        !settings.mistral_api_key &&
        !settings.openai_compatible_base_url && (
          <Alert>
            <Settings className="h-4 w-4 mt-2" />
            <div className="flex flex-row justify-between pt-2">
              <div className="flex flex-col">
                <AlertTitle>Il faut configurer une IA pour analyser les fichiers</AlertTitle>
                <AlertDescription>
                  Configure une IA dans les réglages pour utiliser l’analyse.
                </AlertDescription>
              </div>
              <Link href="/settings/llm">
                <Button>Aller aux réglages</Button>
              </Link>
            </div>
          </Alert>
        )}

      <main className="flex flex-col gap-5">
        {files.map((file) => (
          <Card
            key={file.id}
            id={file.id}
            className="flex flex-row flex-wrap md:flex-nowrap justify-center items-start gap-5 p-5 bg-gradient-to-br from-violet-50/80 via-indigo-50/80 to-white dark:from-violet-950/40 dark:via-indigo-950/30 dark:to-card dark:border-violet-900/60 border-violet-200/60 rounded-2xl"
          >
            <div className="w-full max-w-[500px]">
              <Card>
                <FilePreview file={file} />
              </Card>
            </div>

            <div className="w-full">
              {(() => {
                const m = (file.metadata ?? {}) as { membreNom?: string; aRembourser?: boolean; description?: string }
                return m.membreNom ? (
                  <p className="mb-3 rounded-md border bg-white px-3 py-2 text-sm">
                    📨 Envoyé par <b>{m.membreNom}</b>
                    {m.aRembourser ? " · payé avec son argent : à rembourser" : ""}
                    {m.description ? ` · « ${m.description} »` : ""}
                  </p>
                ) : null
              })()}
              <AnalyzeForm
                file={file}
                categories={categories}
                projects={projects}
                currencies={currencies}
                fields={fields}
                settings={settings}
                analyzeConcurrency={analyzeConcurrency}
              />
            </div>
          </Card>
        ))}
        {files.length == 0 && (
          <div className="flex flex-col items-center justify-center gap-2 h-full min-h-[600px]">
            <PartyPopper className="w-12 h-12 text-muted-foreground" />
            <p className="pt-4 text-muted-foreground">Tout est trié, bravo !</p>
            <p className="flex flex-row gap-2 text-muted-foreground">
              <span>Glisse ici de nouveaux fichiers à analyser</span>
              <Upload />
            </p>
            {settings.cloud_entree && <BoutonRelever />}

            <div className="flex flex-row gap-5 mt-8">
              <UploadButton>
                <Upload /> Envoyer un fichier
              </UploadButton>
              <Button variant="outline" asChild>
                <Link href="/transactions">
                  <FileText />
                  Aller aux transactions
                </Link>
              </Button>
            </div>
          </div>
        )}
      </main>
    </>
  )
}
