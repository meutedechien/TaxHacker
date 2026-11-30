"use client"

import { addProjectAction } from "@/app/(app)/settings/actions"
import { Project } from "@/prisma/client"
import type { Prisma } from "@/prisma/client"
import { SelectProps } from "@radix-ui/react-select"
import { FormSelect } from "./simple"

export const FormSelectProject = ({
  title,
  projects,
  emptyValue,
  placeholder,
  hideIfEmpty = false,
  isRequired = false,
  ...props
}: {
  title: string
  projects: Project[]
  emptyValue?: string
  placeholder?: string
  hideIfEmpty?: boolean
  isRequired?: boolean
} & SelectProps) => {
  return (
    <FormSelect
      title={title}
      items={projects.map((project) => ({
        code: project.code,
        name: project.name,
        color: project.color,
        icon: project.icon,
      }))}
      emptyValue={emptyValue}
      placeholder={placeholder}
      hideIfEmpty={hideIfEmpty}
      isRequired={isRequired}
      createLabel="Nouveau projet"
      onCreate={async (data) => {
        const r = await addProjectAction(data as Prisma.ProjectCreateInput)
        if ("project" in r && r.project) return r.project
        return ("error" in r && r.error) || "Impossible de créer le projet"
      }}
      {...props}
    />
  )
}
