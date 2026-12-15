"use client"

import { saveProfileAction } from "@/app/(app)/settings/actions"
import { FormError } from "@/components/forms/error"
import { FormAvatar, FormInput, FormTextarea } from "@/components/forms/simple"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { User } from "@/prisma/client"
import { CircleCheckBig } from "lucide-react"
import { useActionState } from "react"

export default function ProfileSettingsForm({ user, contact }: { user: User; contact: string }) {
  const [saveState, saveAction, pending] = useActionState(saveProfileAction, null)

  return (
    <div className="space-y-8">
      <form action={saveAction} className="space-y-8">
        <div className="space-y-4">
          <h3 className="text-lg font-semibold">Ton profil</h3>
          <FormAvatar
            title="Avatar"
            name="avatar"
            className="w-24 h-24"
            defaultValue={user.avatar ? user.avatar + "?" + user.id : ""}
          />
          <FormInput title="Nom du compte" name="name" defaultValue={user.name || ""} />
          <div className="flex flex-row items-center gap-4">
            <Button type="submit" disabled={pending}>
              {pending ? "Enregistrement…" : "Enregistrer"}
            </Button>
            {saveState?.success && (
              <p className="text-green-500 flex flex-row items-center gap-2">
                <CircleCheckBig />
                Enregistré !
              </p>
            )}
          </div>
        </div>

        <Separator />

        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="text-lg font-semibold">Tes coordonnées</h3>
            <p className="text-sm text-muted-foreground">Utilisé sur les factures et comme valeur par défaut.</p>
          </div>
          <FormInput
            title="Nom (asso, entreprise)"
            name="businessName"
            placeholder="Mon association ou mon entreprise"
            defaultValue={user.businessName ?? ""}
          />
          <FormTextarea
            title="Adresse"
            name="businessAddress"
            placeholder="Rue, NPA, ville, pays, n° TVA"
            defaultValue={user.businessAddress ?? ""}
          />
          <FormTextarea
            title="Contact (à droite sous le logo)"
            name="business_contact"
            placeholder="Nom, e-mail, téléphone"
            defaultValue={contact}
          />
          <FormTextarea
            title="Coordonnées bancaires"
            name="businessBankDetails"
            placeholder="Banque, numéro de compte, BIC, IBAN, modalités de paiement…"
            defaultValue={user.businessBankDetails ?? ""}
          />
          <FormAvatar title="Logo" name="businessLogo" className="w-52 h-52" defaultValue={user.businessLogo ?? ""} />
        </div>

        <div className="flex flex-row items-center gap-4">
          <Button type="submit" disabled={pending}>
            {pending ? "Enregistrement…" : "Enregistrer"}
          </Button>
          {saveState?.success && (
            <p className="text-green-500 flex flex-row items-center gap-2">
              <CircleCheckBig />
              Enregistré !
            </p>
          )}
        </div>

        {saveState?.error && <FormError>{saveState.error}</FormError>}
      </form>
    </div>
  )
}
