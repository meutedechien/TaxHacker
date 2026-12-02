"use server"

import { COOKIE_ASSO, creerAsso } from "@/lib/associations"
import { getCurrentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { cookies } from "next/headers"

const garder = async (id: string) =>
  (await cookies()).set(COOKIE_ASSO, id, { httpOnly: true, sameSite: "lax", maxAge: 365 * 24 * 3600, path: "/" })

export async function changerAssoAction(id: string) {
  await getCurrentUser() // réservé à l'admin (proxy.ts)
  if (await prisma.user.findUnique({ where: { id }, select: { id: true } })) await garder(id)
}

export async function creerAssoAction(nom: string) {
  const actuelle = await getCurrentUser()
  nom = nom.trim().slice(0, 80)
  if (!nom) return
  await garder((await creerAsso(nom, actuelle.id)).id)
}
