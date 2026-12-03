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
      {/* une ligne par règle ; ✎ la déplie pour la modifier */}
      <div className="divide-y rounded-lg border">
        {regles.length === 0 && <p className="p-4 text-sm text-muted-foreground">Aucune règle pour l’instant.</p>}
        {regles.map((r) => {
          const n = lignes.filter((l) => regleTouche(r, l.libelle)).length
          const nom = (liste: { code: string; name: string }[], code: string | null) =>
            liste.find((x) => x.code === code)?.name
          const infos = [
            r.fournisseur && `Fournisseur : ${r.fournisseur}`,
            nom(choix.categories, r.categorie),
            nom(choix.projets, r.projet),
            r.note && `Note : ${r.note}`,
          ].filter(Boolean)
          return (
            <details key={r.id} className="group">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm hover:bg-accent">
                <b className="min-w-0 flex-1 truncate">« {r.motif} »</b>
                <span className="rounded-full border px-2 py-0.5 text-xs">
                  {r.valider ? "✔ Validée sans pièce" : "✎ Remplit seulement"}
                </span>
                {infos.map((t) => (
                  <span key={t} className="text-muted-foreground">
                    {t}
                  </span>
                ))}
                <span className="text-muted-foreground">
                  {n} ligne{n > 1 ? "s" : ""}
                </span>
                <span className="text-muted-foreground group-open:hidden" title="Modifier">
                  ✎
                </span>
              </summary>
              <div className="px-4 pb-4">
                <FicheRegle regle={r} {...choix} />
              </div>
            </details>
          )
        })}
      </div>
      <details className="rounded-lg border border-dashed">
        <summary className="cursor-pointer list-none px-4 py-3 font-semibold hover:bg-accent">
          ＋ Nouvelle règle
        </summary>
        <div className="px-4 pb-4">
          <FicheRegle {...choix} />
        </div>
      </details>
    </div>
  )
}
