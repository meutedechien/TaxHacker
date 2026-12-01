"use server"

import { getCurrentUser } from "@/lib/auth"
import { listerDossiers, listerRemotes, releverEntree } from "@/lib/cloud"
import { updateSettings } from "@/models/settings"
import { revalidatePath } from "next/cache"

const erreur = (e: unknown) => ({ ok: false as const, erreur: e instanceof Error ? e.message.slice(0, 300) : String(e) })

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

export async function enregistrerDossierAction(code: "cloud_entree" | "cloud_trie" | "cloud_entree_sous" | "cloud_nom", valeur: string) {
  const user = await getCurrentUser()
  await updateSettings(user.id, code, valeur.trim())
  revalidatePath("/settings/cloud")
}

// Relevé à la demande : import immédiat, analyse en arrière-plan.
export async function releverAction() {
  const user = await getCurrentUser()
  void releverEntree(user).catch((e) => console.error("Relevé :", e))
}
