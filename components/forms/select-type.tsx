import { SelectProps } from "@radix-ui/react-select"
import { FormSelect } from "./simple"

export const FormSelectType = ({
  title,
  emptyValue,
  placeholder,
  hideIfEmpty = false,
  isRequired = false,
  ...props
}: {
  title: string
  emptyValue?: string
  placeholder?: string
  hideIfEmpty?: boolean
  isRequired?: boolean
} & SelectProps) => {
  const items = [
    // pictogrammes (comme catégories et projets) au lieu de badges texte, qui se faisaient couper
    { code: "expense", name: "Dépense", icon: "lucide:circle-arrow-down", color: "#dc2626" },
    { code: "income", name: "Recette", icon: "lucide:circle-arrow-up", color: "#16a34a" },
    { code: "pending", name: "En attente", icon: "lucide:clock", color: "#6b7280" },
    { code: "other", name: "Autre", icon: "lucide:circle-help", color: "#6b7280" },
  ]

  return (
    <FormSelect
      title={title}
      items={items}
      emptyValue={emptyValue}
      placeholder={placeholder}
      hideIfEmpty={hideIfEmpty}
      isRequired={isRequired}
      {...props}
    />
  )
}
