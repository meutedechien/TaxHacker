"use client"
import { FormSelectCurrency } from "@/components/forms/select-currency"
import { FormAvatar, FormInput, FormSelect, FormTextarea } from "@/components/forms/simple"
import { Button } from "@/components/ui/button"
import { PROVIDERS } from "@/lib/llm-providers"
import { DEFAULT_CURRENCIES } from "@/models/defaults-data"
import { Info } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { selfHostedGetStartedAction } from "../actions"

type Props = {
  defaultProvider: string
  defaultApiKeys: Record<string, string>
}

const SANS_IA = "aucun"

export default function SelfHostedSetupFormClient({ defaultProvider, defaultApiKeys }: Props) {
  const [provider, setProvider] = useState(defaultProvider)
  const selected = PROVIDERS.find((p) => p.key === provider)
  const getDefaultApiKey = useCallback((providerKey: string) => defaultApiKeys[providerKey] ?? "", [defaultApiKeys])

  const [apiKey, setApiKey] = useState(getDefaultApiKey(provider))
  const userTyped = useRef(false)

  useEffect(() => {
    if (!userTyped.current) {
      setApiKey(getDefaultApiKey(provider))
    }
    userTyped.current = false
  }, [provider, getDefaultApiKey])

  return (
    <form action={selfHostedGetStartedAction} className="flex flex-col gap-8 pt-8">
      <fieldset className="flex flex-col gap-4 text-left">
        <legend className="mb-2 font-semibold text-foreground">Ton association ou ton activité</legend>
        <FormInput title="Nom" name="businessName" placeholder="Mon association" required autoFocus />
        <div className="flex flex-row items-start gap-4">
          <FormAvatar title="Logo (facultatif)" name="businessLogo" className="h-28 w-28" />
          <div className="flex flex-1 flex-col gap-4">
            <FormTextarea title="Adresse (facultatif)" name="businessAddress" placeholder="Rue, NPA, ville" />
            <FormTextarea title="Compte bancaire (facultatif)" name="businessBankDetails" placeholder="Banque, IBAN" />
          </div>
        </div>
        <small className="text-xs text-muted-foreground">
          Utilisé sur les factures ; modifiable plus tard dans Profil.
        </small>
      </fieldset>

      <p className="-mb-4 text-left font-semibold text-foreground">Réglages de départ</p>
      <div className="flex flex-row gap-4 items-center justify-center">
        <FormSelect
          title="Lecture des tickets"
          name="provider"
          value={provider}
          onValueChange={setProvider}
          items={[
            ...PROVIDERS.map((p) => ({ code: p.key, name: p.label, logo: p.logo })),
            { code: SANS_IA, name: "Sans IA (je remplis à la main)" },
          ]}
        />
        <FormSelectCurrency
          title="Devise par défaut"
          name="default_currency"
          defaultValue="CHF"
          currencies={DEFAULT_CURRENCIES}
        />
      </div>

      <details className="rounded-md border p-3 text-left text-sm">
        <summary className="flex cursor-pointer items-center gap-2 font-medium text-foreground">
          <Info className="h-4 w-4 shrink-0" /> Pourquoi une IA ?
        </summary>
        <div className="mt-2 flex flex-col gap-2 text-muted-foreground">
          <p>
            L’IA lit la photo ou le PDF d’un ticket et remplit seule le fournisseur, la date, le montant et la devise.
            Tu n’as plus qu’à vérifier et valider.
          </p>
          <p>
            Sans IA, tout fonctionne aussi : tu recopies toi-même ce qui est écrit sur le ticket. C’est plus long, mais
            gratuit et rien ne sort de ton serveur.
          </p>
          <p>Tu peux changer d’avis plus tard dans Réglages → IA.</p>
        </div>
      </details>

      {selected && (
        <div>
          <FormInput
            title={`Clé API ${selected.label}`}
            name={selected.apiKeyName}
            value={apiKey ?? ""}
            onChange={(e) => {
              setApiKey(e.target.value)
              userTyped.current = true
            }}
            placeholder={selected.placeholder}
          />
          <small className="text-xs text-muted-foreground flex justify-center mt-2">
            Clé disponible sur
            {" "}
            <a href={selected.help.url} target="_blank" className="underline">
              {selected.help.label}
            </a>
          </small>
        </div>
      )}
      {selected?.baseUrlName && (
        <div>
          <FormInput
            title={`Adresse du serveur ${selected.label}`}
            name={selected.baseUrlName}
            defaultValue={selected.defaultBaseUrl}
            placeholder="http://localhost:11434/v1"
          />
        </div>
      )}
      <Button type="submit" className="w-auto p-6">
        Commencer
      </Button>
    </form>
  )
}
