import { CrudTable } from "@/components/settings/crud"
import { SettingsPageHeader } from "@/components/settings/page-header"
import { Separator } from "@/components/ui/separator"
import { getCurrentUser } from "@/lib/auth"
import { lireCarnet } from "@/lib/cartes"
import { prisma } from "@/lib/db"
import { getSettings, updateSettings } from "@/models/settings"
import { revalidatePath } from "next/cache"

// Moyens de paiement = options du champ « moyen_paiement » ; cartes = réglage « known_cards ».
async function lireMoyens(userId: string) {
  const f = await prisma.field.findFirst({ where: { userId, code: "moyen_paiement" } })
  return { f, moyens: Array.isArray(f?.options) ? (f.options as string[]) : [] }
}

async function ecrireMoyens(change: (m: string[]) => string[]) {
  const user = await getCurrentUser()
  const { f, moyens } = await lireMoyens(user.id)
  if (!f) return { success: false, error: "Champ « Moyen de paiement » introuvable" }
  await prisma.field.update({ where: { id: f.id }, data: { options: change(moyens) } })
  revalidatePath("/settings/payments")
  return { success: true }
}

async function ecrireCarnet(change: (c: ReturnType<typeof lireCarnet>) => void) {
  const user = await getCurrentUser()
  const carnet = lireCarnet((await getSettings(user.id)).known_cards)
  change(carnet)
  await updateSettings(user.id, "known_cards", JSON.stringify(carnet))
  revalidatePath("/settings/payments")
  return { success: true }
}

const quatre = (v: unknown) =>
  String(v ?? "")
    .replace(/\D/g, "")
    .slice(-4)

export default async function PaymentsSettingsPage() {
  const user = await getCurrentUser()
  const [{ moyens }, settings] = await Promise.all([lireMoyens(user.id), getSettings(user.id)])
  const cartes = Object.entries(lireCarnet(settings.known_cards)).map(([code, c]) => ({
    code,
    qui: c.qui,
    moyen: c.moyen,
    isEditable: true,
    isDeletable: true,
  }))

  return (
    <div className="space-y-8">
      <SettingsPageHeader
        title="Paiements"
        description="Les moyens de paiement du menu, et les cartes connues : leurs 4 derniers chiffres remplissent « Payé par » tout seuls."
      />
      <h2 className="text-lg font-semibold">Cartes connues</h2>
      <CrudTable
        items={cartes}
        columns={[
          { key: "code", label: "4 derniers chiffres", editable: true },
          { key: "qui", label: "Payé par", editable: true },
          { key: "moyen", label: "Moyen", editable: true },
        ]}
        onAdd={async (d) => {
          "use server"
          const n = quatre(d.code)
          if (n.length !== 4) return { success: false, error: "Il faut 4 chiffres" }
          return ecrireCarnet(
            (c) => void (c[n] = { qui: String(d.qui ?? ""), moyen: String(d.moyen || "Carte bancaire") })
          )
        }}
        onEdit={async (code, d) => {
          "use server"
          const n = quatre(d.code ?? code)
          if (n.length !== 4) return { success: false, error: "Il faut 4 chiffres" }
          return ecrireCarnet((c) => {
            const avant = c[code]
            delete c[code]
            c[n] = { qui: String(d.qui ?? avant?.qui ?? ""), moyen: String(d.moyen ?? avant?.moyen ?? "") }
          })
        }}
        onDelete={async (code) => {
          "use server"
          return ecrireCarnet((c) => void delete c[code])
        }}
      />
      <Separator />
      <h2 className="text-lg font-semibold">Moyens de paiement (menu)</h2>
      <CrudTable
        items={moyens.map((m) => ({ code: m, name: m, isEditable: true, isDeletable: true }))}
        columns={[{ key: "name", label: "Nom", editable: true }]}
        onAdd={async (d) => {
          "use server"
          const n = String(d.name ?? "").trim()
          return n ? ecrireMoyens((m) => (m.includes(n) ? m : [...m, n])) : { success: false, error: "Nom vide" }
        }}
        onEdit={async (code, d) => {
          "use server"
          const n = String(d.name ?? "").trim()
          return n ? ecrireMoyens((m) => m.map((x) => (x === code ? n : x))) : { success: false, error: "Nom vide" }
        }}
        onDelete={async (code) => {
          "use server"
          return ecrireMoyens((m) => m.filter((x) => x !== code))
        }}
      />
    </div>
  )
}
