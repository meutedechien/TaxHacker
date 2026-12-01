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
    { code: "expense", name: "Dépense", icon: "mdi:arrow-up-circle", color: "#dc2626" },
    { code: "income", name: "Recette", icon: "mdi:arrow-down-circle", color: "#16a34a" },
    { code: "pending", name: "En attente", icon: "mdi:clock", color: "#6b7280" },
    { code: "other", name: "Autre", icon: "mdi:help-circle", color: "#6b7280" },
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
