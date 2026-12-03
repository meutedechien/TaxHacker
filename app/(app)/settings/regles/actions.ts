"use server"

import { getCurrentUser } from "@/lib/auth"
import { appliquerRegles, ecrireRegles, lireRegles, Regle } from "@/models/releves"
import { revalidatePath } from "next/cache"

// enregistre une règle (nouvelle si id vide), puis valide tout de suite les lignes qu'elle touche
export async function enregistrerRegleAction(r: Omit<Regle, "id"> & { id?: string }) {
  const user = await getCurrentUser()
  const motif = r.motif.trim()
  if (!motif) return { ok: false, erreur: "Écris le texte à reconnaître", n: 0 }
  const nette: Regle = {
    id: r.id || crypto.randomUUID(),
    motif,
    valider: r.valider,
    fournisseur: r.fournisseur?.trim() || null,
    categorie: r.categorie || null,
    projet: r.projet || null,
    note: r.note?.trim() || null,
  }
  const regles = await lireRegles(user.id)
  const i = regles.findIndex((x) => x.id === nette.id)
  if (i >= 0) regles[i] = nette
  else regles.push(nette)
  await ecrireRegles(user.id, regles)
  const n = await appliquerRegles(user.id)
  revalidatePath("/settings/regles")
  revalidatePath("/releves")
  return { ok: true, n }
}

export async function supprimerRegleAction(id: string) {
  const user = await getCurrentUser()
  await ecrireRegles(
    user.id,
    (await lireRegles(user.id)).filter((r) => r.id !== id)
  )
  revalidatePath("/settings/regles")
  revalidatePath("/releves")
}
