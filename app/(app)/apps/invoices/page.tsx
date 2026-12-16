import { getCurrentUser } from "@/lib/auth"
import { getAppData } from "@/models/apps"
import { getCurrencies } from "@/models/currencies"
import { getSettings } from "@/models/settings"
import { InvoiceGenerator } from "./components/invoice-generator"
import { InvoiceTemplate } from "./default-templates"
import { manifest } from "./manifest"
import { InvoiceFormData } from "./components/invoice-page"

// devis enregistrés (registre) : on garde tout le formulaire pour le rouvrir ou le transformer en facture
export type DevisEnregistre = {
  id: string
  numero: string
  client: string
  date: string
  total: number
  facture?: string // date à laquelle il a été transformé en facture
  formData: InvoiceFormData
  // factures enregistrées : la transaction et son PDF, réécrits quand on modifie la facture
  transactionId?: string
  fileId?: string
  sens?: "recette" | "note_de_frais"
}

export type InvoiceAppData = {
  templates: InvoiceTemplate[]
  devis?: DevisEnregistre[]
  factures?: DevisEnregistre[]
  clients?: string[] // carnet : texte complet « Pour / Facturé à », mémorisé à chaque enregistrement
}

export default async function InvoicesApp() {
  const user = await getCurrentUser()
  const settings = await getSettings(user.id)
  const currencies = await getCurrencies(user.id)
  const appData = (await getAppData(user, "invoices")) as InvoiceAppData | null

  return (
    <div>
      <header className="flex flex-wrap items-center justify-between gap-2 mb-8">
        <h2 className="flex flex-row gap-3 md:gap-5">
          <span className="text-3xl font-bold tracking-tight">
            {manifest.icon} {manifest.name}
          </span>
        </h2>
      </header>
      <InvoiceGenerator user={user} settings={settings} currencies={currencies} appData={appData} />
    </div>
  )
}
