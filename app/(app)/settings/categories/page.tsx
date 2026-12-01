import CategoryDefaultForm from "@/components/settings/category-default-form"
import { Lexique } from "./lexique"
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
      <Lexique comptes={categories.map((c) => c.compte).filter((c): c is string => !!c)} />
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

