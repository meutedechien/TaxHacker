"use client"

import { addCategoryAction } from "@/app/(app)/settings/actions"
import { Category } from "@/prisma/client"
import type { Prisma } from "@/prisma/client"
import { SelectProps } from "@radix-ui/react-select"
import { useMemo } from "react"
import { FormSelect } from "./simple"

export const FormSelectCategory = ({
  title,
  categories,
  emptyValue,
  placeholder,
  hideIfEmpty = false,
  isRequired = false,
  ...props
}: {
  title: string
  categories: Category[]
  emptyValue?: string
  placeholder?: string
  hideIfEmpty?: boolean
  isRequired?: boolean
} & SelectProps) => {
  const items = useMemo(
    () =>
      categories.map((category) => ({
        code: category.code,
        name: category.name,
        color: category.color,
        icon: category.icon,
      })),
    [categories]
  )
  return (
    <FormSelect
      title={title}
      items={items}
      emptyValue={emptyValue}
      placeholder={placeholder}
      hideIfEmpty={hideIfEmpty}
      isRequired={isRequired}
      createLabel="Nouvelle catégorie"
      onCreate={async (data) => {
        const r = await addCategoryAction(data as Prisma.CategoryCreateInput)
        if ("category" in r && r.category) return r.category
        return ("error" in r && r.error) || "Impossible de créer la catégorie"
      }}
      {...props}
    />
  )
}
