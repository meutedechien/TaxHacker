// Sens d'une référence comptable (plan PME) : 3xxx = recette, 4xxx à 8xxx = dépense, sinon inconnu.
export function sensCompte(compte: unknown): "income" | "expense" | null {
  const c = String(compte ?? "").trim()[0]
  if (c === "3") return "income"
  if (c && "45678".includes(c)) return "expense"
  return null
}

// Catégories proposées pour un type : celles du bon sens + celles sans sens + la valeur actuelle.
export function categoriesPourType<T extends { code: string; compte?: string | null }>(cats: T[], type: unknown, actuelle?: unknown) {
  if (type !== "income" && type !== "expense") return cats
  return cats.filter((c) => c.code === actuelle || [type, null].includes(sensCompte(c.compte)))
}

// pictogrammes identiques au menu Type ; pleins (daltonisme) : sortie = haut rouge, entrée = bas vert
export const PICTO_SENS = {
  income: { icon: "mdi:arrow-down-circle", color: "#16a34a", nom: "Recette" },
  expense: { icon: "mdi:arrow-up-circle", color: "#dc2626", nom: "Dépense" },
}
