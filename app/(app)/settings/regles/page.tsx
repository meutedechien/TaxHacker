import { getCurrentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { getCategories } from "@/models/categories"
import { getProjects } from "@/models/projects"
import { lireRegles, regleTouche } from "@/models/releves"
import { FicheRegle } from "./fiche"

export const metadata = { title: "Règles automatiques" }

export default async function ReglesPage() {
  const user = await getCurrentUser()
  const [regles, categories, projets, lignes] = await Promise.all([
    lireRegles(user.id),
    getCategories(user.id),
    getProjects(user.id),
    prisma.ligneBancaire.findMany({ where: { userId: user.id }, select: { libelle: true } }),
  ])
  const choix = {
    categories: categories.map((c) => ({ code: c.code, name: c.name })),
    projets: projets.map((p) => ({ code: p.code, name: p.name })),
  }
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <header>
        <h2 className="text-3xl font-bold tracking-tight">Règles automatiques</h2>
        <p className="text-muted-foreground">
          Pour les lignes de relevé qui reviennent (frais bancaires, intérêts, loyer…). Si le libellé de la banque
          contient le texte, la transaction prend ces réglages. Avec « Valider sans pièce », la ligne est pointée toute
          seule, tout de suite et à chaque import — sauf si un vrai ticket lui correspond.
        </p>
      </header>
      {regles.map((r) => (
        <FicheRegle key={r.id} regle={r} {...choix} touchees={lignes.filter((l) => regleTouche(r, l.libelle)).length} />
      ))}
      <FicheRegle {...choix} />
    </div>
  )
}
