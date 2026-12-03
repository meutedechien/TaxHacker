"use server"

import { getCurrentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { hacher } from "@/lib/secret"
import { randomBytes, randomInt } from "crypto"
import { revalidatePath } from "next/cache"

const nouveauCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0")

// le code n'est montré qu'une fois (on ne garde que son empreinte)
export async function ajouterMembreAction(nom: string) {
  const user = await getCurrentUser()
  nom = nom.trim().slice(0, 60)
  if (!nom) return { ok: false as const, erreur: "Il faut un nom." }
  const code = nouveauCode()
  const m = await prisma.membre.create({
    data: { userId: user.id, nom, jeton: randomBytes(18).toString("base64url"), code: hacher(code) },
  })
  revalidatePath("/settings/membres")
  return { ok: true as const, id: m.id, code }
}

export async function nouveauCodeAction(id: string) {
  const user = await getCurrentUser()
  const code = nouveauCode()
  await prisma.membre.updateMany({ where: { id, userId: user.id }, data: { code: hacher(code), codeProvisoire: true } })
  return { ok: true as const, id, code }
}

export async function activerMembreAction(id: string, actif: boolean) {
  const user = await getCurrentUser()
  await prisma.membre.updateMany({ where: { id, userId: user.id }, data: { actif } })
  revalidatePath("/settings/membres")
}

// nouveau lien : l'ancien ne marche plus (lien perdu, téléphone volé…)
export async function nouveauLienAction(id: string) {
  const user = await getCurrentUser()
  await prisma.membre.updateMany({
    where: { id, userId: user.id },
    data: { jeton: randomBytes(18).toString("base64url") },
  })
  revalidatePath("/settings/membres")
}

// ses transactions restent (sans nom de membre), ses tickets en attente aussi
export async function supprimerMembreAction(id: string) {
  const user = await getCurrentUser()
  await prisma.membre.deleteMany({ where: { id, userId: user.id } })
  revalidatePath("/settings/membres")
}
