"use server"

import { getCurrentUser } from "@/lib/auth"
import { listerDossiers, listerRemotes, rangerTout, releverEntree } from "@/lib/cloud"
import { updateSettings } from "@/models/settings"
import { revalidatePath } from "next/cache"

const erreur = (e: unknown) => ({
  ok: false as const,
  erreur: e instanceof Error ? e.message.slice(0, 300) : String(e),
})

export async function remotesAction() {
  try {
    return { ok: true as const, liste: await listerRemotes() }
  } catch (e) {
    return erreur(e)
  }
}

export async function dossiersAction(chemin: string) {
  await getCurrentUser()
  try {
    return { ok: true as const, liste: await listerDossiers(chemin) }
  } catch (e) {
    return erreur(e)
  }
}

export async function enregistrerDossierAction(
  code: "cloud_entree" | "cloud_trie" | "cloud_entree_sous" | "cloud_nom",
  valeur: string
) {
  const user = await getCurrentUser()
  await updateSettings(user.id, code, valeur.trim())
  revalidatePath("/settings/cloud")
}

// Relevé à la demande : import immédiat, analyse en arrière-plan.
export async function releverAction() {
  const user = await getCurrentUser()
  // attend l'import (pas l'analyse, qui continue en fond)
  try {
    const r = await releverEntree(user, true)
    revalidatePath("/unsorted")
    return { ok: true as const, ...r }
  } catch (e) {
    return { ok: false as const, erreur: e instanceof Error ? e.message : String(e) }
  }
}

// Range d'un coup les pièces validées avant le choix du dossier Trié.
export async function rangerToutAction() {
  const user = await getCurrentUser()
  try {
    return { ok: true as const, ...(await rangerTout(user)) }
  } catch (e) {
    return erreur(e)
  }
}
