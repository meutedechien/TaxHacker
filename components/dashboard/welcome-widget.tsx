import { Button } from "@/components/ui/button"
import { Card, CardDescription, CardTitle } from "@/components/ui/card"
import { ColoredText } from "@/components/ui/colored-text"
import { getCurrentUser } from "@/lib/auth"
import config from "@/lib/config"
import { getSettings, updateSettings } from "@/models/settings"
import { Banknote, ChartBarStacked, FolderOpenDot, Key, TextCursorInput, X } from "lucide-react"
import { revalidatePath } from "next/cache"
import Image from "next/image"
import Link from "next/link"

export async function WelcomeWidget() {
  const user = await getCurrentUser()
  const settings = await getSettings(user.id)

  return (
    <Card className="flex flex-col lg:flex-row items-start gap-10 p-10 w-full">
      <Image src="/logo/1024.png" alt="Logo" width={128} height={128} className="w-32 h-32 rounded-2xl" />
      <div className="flex flex-col">
        <CardTitle className="flex items-center justify-between">
          <span className="text-2xl font-bold">
            <ColoredText>Bienvenue dans Comptasso 👋</ColoredText>
          </span>
          <Button
            variant="outline"
            size="icon"
            onClick={async () => {
              "use server"
              await updateSettings(user.id, "is_welcome_message_hidden", "true")
              revalidatePath("/")
            }}
          >
            <X className="h-4 w-4" />
          </Button>
        </CardTitle>
        <CardDescription className="mt-5 text-base">
          <p className="mb-3">
            Je suis une petite appli de compta qui t’aide à venir à bout des tickets, reçus et factures, avec l’IA.
            Voici ce que je sais faire :
          </p>
          <ul className="mb-5 list-disc pl-5 space-y-1">
            <li>
              <strong>Envoie-moi une photo ou un PDF</strong> : je le lis, je le classe et je l’enregistre comme
              transaction.
            </li>
            <li>
              Je peux <strong>convertir les devises automatiquement</strong> et retrouver le taux de change d’une date
              donnée.
            </li>
            <li>
              Toutes <strong>les consignes de l’IA sont modifiables</strong> : pour les champs, les catégories et les
              projets, dans les réglages.
            </li>
            <li>
              J’enregistre les données dans une <strong>base de données locale</strong> et je peux tout exporter en CSV
              et en ZIP.
            </li>
            <li>
              Tu peux même <strong>créer tes propres champs</strong> : l’IA les remplit et ils sont inclus dans l’export
              CSV.
            </li>
            <li>
              Je suis encore <strong>tout jeune</strong> et je peux me tromper : vérifie toujours !
            </li>
          </ul>
        </CardDescription>
        <div className="flex flex-wrap gap-2 mt-8">
          {config.selfHosted.isEnabled &&
            ![
              settings.openai_api_key,
              settings.google_api_key,
              settings.mistral_api_key,
              settings.openai_compatible_base_url,
            ].some(Boolean) && (
              <Link href="/settings/llm">
                <Button>
                  <Key className="h-4 w-4" />
                  Indique ta clé d’IA ici
                </Button>
              </Link>
            )}
          <Link href="/settings/currencies">
            <Button variant="outline">
              <Banknote className="h-4 w-4" />
              Devise : {settings.default_currency}
            </Button>
          </Link>
          <Link href="/settings/categories">
            <Button variant="outline">
              <ChartBarStacked className="h-4 w-4" />
              Catégories
            </Button>
          </Link>
          <Link href="/settings/projects">
            <Button variant="outline">
              <FolderOpenDot className="h-4 w-4" />
              Projets
            </Button>
          </Link>
          <Link href="/settings/fields">
            <Button variant="outline">
              <TextCursorInput className="h-4 w-4" />
              Champs perso
            </Button>
          </Link>
        </div>
      </div>
    </Card>
  )
}
