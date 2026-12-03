import { addProjectAction, deleteProjectAction, editProjectAction } from "@/app/(app)/settings/actions"
import { CrudTable } from "@/components/settings/crud"
import { SettingsPageHeader } from "@/components/settings/page-header"
import { getCurrentUser } from "@/lib/auth"
import { randomHexColor } from "@/lib/utils"
import { getProjects } from "@/models/projects"
import { Prisma } from "@/prisma/client"

export default async function ProjectsSettingsPage() {
  const user = await getCurrentUser()
  const projects = await getProjects(user.id)
  const projectsWithActions = projects.map((project) => ({
    ...project,
    isEditable: true,
    isDeletable: true,
  }))

  return (
    <div className="space-y-6">
      <SettingsPageHeader
        title="Projets"
        description="Les projets séparent tes activités, par exemple : activité principale, événement, perso. Ils servent à trier les transactions et les statistiques."
      />
      <CrudTable
        items={projectsWithActions}
        columns={[
          { key: "name", label: "Nom", editable: true },
          { key: "llm_prompt", label: "Consigne IA", editable: true },
          { key: "color", label: "Couleur", type: "color", defaultValue: randomHexColor(), editable: true },
          { key: "icon", label: "Picto", type: "icon", editable: true },
        ]}
        onDelete={async (code) => {
          "use server"
          return await deleteProjectAction(code)
        }}
        onAdd={async (data) => {
          "use server"
          return await addProjectAction(data as Prisma.ProjectCreateInput)
        }}
        onEdit={async (code, data) => {
          "use server"
          return await editProjectAction(code, data as Prisma.ProjectUpdateInput)
        }}
      />
    </div>
  )
}
