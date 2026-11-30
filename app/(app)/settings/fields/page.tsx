import { addFieldAction, deleteFieldAction, editFieldAction } from "@/app/(app)/settings/actions"
import { CrudTable } from "@/components/settings/crud"
import { SettingsPageHeader } from "@/components/settings/page-header"
import { getCurrentUser } from "@/lib/auth"
import { getFields } from "@/models/fields"
import { Prisma } from "@/prisma/client"

export default async function FieldsSettingsPage() {
  const user = await getCurrentUser()
  const fields = await getFields(user.id)
  const fieldsWithActions = fields.map((field) => ({
    ...field,
    isEditable: true,
    isDeletable: field.isExtra,
  }))

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="Champs"
        description="Ajoute des champs aux transactions, ajuste les consignes de l’IA ou masque les champs inutiles. Laisse la consigne vide pour un champ que tu remplis à la main."
      />
      <CrudTable
        items={fieldsWithActions}
        columns={[
          { key: "name", label: "Nom", editable: true },
          {
            key: "type",
            label: "Type",
            type: "select",
            options: ["string", "number", "boolean"],
            defaultValue: "string",
            editable: true,
          },
          { key: "llm_prompt", label: "Consigne IA", editable: true },
          {
            key: "isVisibleInList",
            label: "Afficher dans le tableau",
            type: "checkbox",
            defaultValue: false,
            editable: true,
          },
          {
            key: "isVisibleInAnalysis",
            label: "Afficher dans l’analyse",
            type: "checkbox",
            defaultValue: false,
            editable: true,
          },
          {
            key: "isRequired",
            label: "Obligatoire",
            type: "checkbox",
            defaultValue: false,
            editable: true,
          },
        ]}
        onDelete={async (code) => {
          "use server"
          return await deleteFieldAction(code)
        }}
        onAdd={async (data) => {
          "use server"
          return await addFieldAction(data as Prisma.FieldCreateInput)
        }}
        onEdit={async (code, data) => {
          "use server"
          return await editFieldAction(code, data as Prisma.FieldUpdateInput)
        }}
      />
    </div>
  )
}
