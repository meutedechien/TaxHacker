"use server"

import { getCurrentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { revalidatePath } from "next/cache"

// ids vides = annuler le remboursement ; date null = pas encore remboursé
export async function rembourserAction(ids: string[], fait: boolean) {
  const user = await getCurrentUser()
  await prisma.transaction.updateMany({
    where: { id: { in: ids }, userId: user.id },
    data: { rembourseLe: fait ? new Date() : null },
  })
  revalidatePath("/remboursements")
}

// facture « pas encore payée » réglée (à la main ; le pointage du relevé le fait aussi)
export async function payeAction(id: string, fait: boolean) {
  const user = await getCurrentUser()
  await prisma.transaction.updateMany({
    where: { id, userId: user.id },
    data: { enAttente: !fait, payeLe: fait ? new Date() : null },
  })
  revalidatePath("/remboursements")
}
