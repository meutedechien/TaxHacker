"use server"

import { getCurrentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { revalidatePath } from "next/cache"

export async function envoyerRetourAction(d: { type: string; nom: string; message: string; page: string }) {
  const user = await getCurrentUser()
  const message = d.message.trim().slice(0, 5000)
  if (!message) return { ok: false, erreur: "Écris ton message" }
  await prisma.retour.create({
    data: {
      userId: user.id,
      type: d.type === "bug" ? "bug" : "idee",
      nom: d.nom.trim().slice(0, 100) || null,
      message,
      page: d.page.slice(0, 300) || null,
    },
  })
  revalidatePath("/settings/retours")
  return { ok: true }
}

export async function traiterRetourAction(id: string, traite: boolean) {
  await getCurrentUser()
  await prisma.retour.update({ where: { id }, data: { traite } })
  revalidatePath("/settings/retours")
}
