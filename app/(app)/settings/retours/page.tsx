import { prisma } from "@/lib/db"
import { getCurrentUser } from "@/lib/auth"
import { BoutonTraite } from "./bouton"

export const metadata = { title: "Bugs et idées" }

// messages laissés par le bouton « Signaler un bug ou une idée » (toutes les associations)
export default async function RetoursPage() {
  await getCurrentUser()
  const retours = await prisma.retour.findMany({ orderBy: [{ traite: "asc" }, { createdAt: "desc" }] })
  return (
    <div className="flex flex-col gap-4">
      <header>
        <h2 className="text-3xl font-bold tracking-tight">Bugs et idées</h2>
        <p className="text-muted-foreground">Ce que les gens ont écrit avec le bouton en bas du menu.</p>
      </header>
      {!retours.length && <p>Aucun message pour l&apos;instant.</p>}
      <ul className="flex flex-col gap-3">
        {retours.map((r) => (
          <li key={r.id} className={`rounded-lg border p-4 ${r.traite ? "opacity-60" : ""}`}>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <b>{r.type === "bug" ? "🐞 Bug" : "💡 Idée"}</b>
              <span className="text-muted-foreground">
                {r.nom || "anonyme"} · {r.createdAt.toLocaleString("fr-CH")}
                {r.page && <> · page {r.page}</>}
              </span>
              <span className="ml-auto">
                <BoutonTraite id={r.id} traite={r.traite} />
              </span>
            </div>
            <p className="mt-2 whitespace-pre-line">{r.message}</p>
          </li>
        ))}
      </ul>
    </div>
  )
}
