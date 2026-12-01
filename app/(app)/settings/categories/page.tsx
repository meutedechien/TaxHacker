import CategoryDefaultForm from "@/components/settings/category-default-form"
import { CrudTable } from "@/components/settings/crud"
import { SettingsPageHeader } from "@/components/settings/page-header"
import { Separator } from "@/components/ui/separator"
import { getCurrentUser } from "@/lib/auth"
import { randomHexColor } from "@/lib/utils"
import { getCategories } from "@/models/categories"
import { getSettings } from "@/models/settings"
import { Prisma } from "@/prisma/client"
import { addCategoryAction, deleteCategoryAction, editCategoryAction } from "@/app/(app)/settings/actions"

export default async function CategoriesSettingsPage() {
  const user = await getCurrentUser()
  const [categories, settings] = await Promise.all([getCategories(user.id), getSettings(user.id)])
  const categoriesWithActions = categories.map((category) => ({
    ...category,
    isEditable: true,
    isDeletable: true,
  }))

  return (
    <div className="space-y-8">
      <SettingsPageHeader
        title="Catégories"
        description="Crée des catégories pour tes recettes et dépenses. Réf. comptable : plan comptable PME suisse (lexique plus bas). Ajoute une consigne pour que l’IA choisisse la bonne catégorie toute seule."
      />
      <CategoryDefaultForm settings={settings} categories={categories} />
      <Separator />
      <Lexique />
      <CrudTable
        items={categoriesWithActions}
        columns={[
          { key: "compte", label: "Réf. comptable", editable: true },
          { key: "name", label: "Nom", editable: true },
          { key: "llm_prompt", label: "Consigne IA", editable: true },
          { key: "color", label: "Couleur", type: "color", defaultValue: randomHexColor(), editable: true },
          { key: "icon", label: "Picto", type: "icon", editable: true },
        ]}
        onDelete={async (code) => {
          "use server"
          return await deleteCategoryAction(code)
        }}
        onAdd={async (data) => {
          "use server"
          return await addCategoryAction(data as Prisma.CategoryCreateInput)
        }}
        onEdit={async (code, data) => {
          "use server"
          return await editCategoryAction(code, data as Prisma.CategoryUpdateInput)
        }}
      />
    </div>
  )
}

// Lexique : comptes courants du plan comptable PME suisse utiles à une association.
const LEXIQUE: [string, [string, string, string][]][] = [
  [
    "3 · Recettes (produits)",
    [
      ["3000", "Ventes et prestations", "factures émises, mandats, spectacles vendus"],
      ["3200", "Recettes d'événements", "billetterie, entrées, bar, stand"],
      ["3400", "Ventes de marchandises", "t-shirts, disques, objets vendus"],
      ["3600", "Subventions", "ville, canton, Loterie romande, fondations"],
      ["3700", "Dons reçus", "dons de particuliers ou d'entreprises, soutiens"],
      ["3800", "Cotisations des membres", "cotisations annuelles"],
      ["3900", "Autres recettes", "remboursements, recettes diverses"],
    ],
  ],
  [
    "4 · Achats pour l'activité",
    [
      ["4000", "Matériel et outillage", "quincaillerie, bois, câbles, instruments, consommables"],
      ["4200", "Marchandises à revendre", "achat de t-shirts, disques, boissons du bar"],
      ["4400", "Prestations de tiers", "cachets d'artistes, techniciens, indépendants"],
      ["4500", "Location de matériel", "son, lumière, scène, véhicule pour un événement"],
    ],
  ],
  [
    "5 · Personnel",
    [
      ["5000", "Salaires", "salaires bruts versés"],
      ["5700", "Charges sociales", "AVS, AI, APG, assurance accidents"],
      ["5800", "Autres frais de personnel", "défraiements, formation des bénévoles"],
    ],
  ],
  [
    "6 · Autres charges",
    [
      ["6000", "Locaux", "loyer, local de répétition, salle"],
      ["6100", "Entretien et réparations", "réparation du matériel ou du local"],
      ["6200", "Transport et déplacements", "essence, train, parking, hôtel, vignette"],
      ["6300", "Assurances", "RC, choses, accidents"],
      ["6400", "Énergie", "électricité, chauffage, eau"],
      ["6500", "Fournitures de bureau", "papeterie, timbres, impressions, envois"],
      ["6510", "Téléphone et internet", "abonnements téléphone, connexion"],
      ["6570", "Logiciels et services en ligne", "licences, abonnements, site web, nom de domaine"],
      ["6600", "Publicité", "affiches, flyers, annonces, réseaux sociaux"],
      ["6640", "Repas et boissons", "repas d'équipe, apéro, représentation"],
      ["6700", "Dons et cadeaux faits", "cadeaux, dons offerts par l'association"],
      ["6800", "Cotisations et droits", "SUISA, fédérations, cotisations à d'autres associations"],
      ["6900", "Frais bancaires", "frais PostFinance, frais de carte, change"],
    ],
  ],
]

function Lexique() {
  return (
    <details className="rounded-md border p-4 text-sm">
      <summary className="cursor-pointer font-medium">Lexique des références comptables</summary>
      <p className="mt-2 text-muted-foreground">
        Pour une nouvelle dépense : cherche ci-dessous le compte qui décrit le mieux ce que tu as acheté, et mets son
        numéro dans la catégorie. Recette = 3xxx, achat pour l&apos;activité = 4xxx, personnel = 5xxx, tout le reste = 6xxx.
        Si rien ne colle, prends le numéro rond de la famille (ex. 6000) et demande à la fiduciaire.
      </p>
      {LEXIQUE.map(([titre, comptes]) => (
        <div key={titre} className="mt-4">
          <h4 className="font-medium">{titre}</h4>
          <dl className="mt-1 grid grid-cols-[4rem_1fr] gap-x-3 gap-y-1">
            {comptes.map(([n, nom, ex]) => (
              <div key={n} className="contents">
                <dt className="font-mono font-semibold">{n}</dt>
                <dd>
                  {nom} <span className="text-muted-foreground">— {ex}</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ))}
    </details>
  )
}
