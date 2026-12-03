import { COOKIE_ASSO } from "@/lib/associations"
import { cookies } from "next/headers"
import { prisma } from "@/lib/db"
import { Prisma } from "@/prisma/client"
import { cache } from "react"
import { isDatabaseEmpty } from "./defaults"
import { createUserDefaults } from "./defaults"

export const SELF_HOSTED_USER = {
  email: "taxhacker@localhost",
  name: "Comptasso",
  membershipPlan: "unlimited",
}

export const getSelfHostedUser = cache(async () => {
  if (!process.env.DATABASE_URL) {
    return null // fix for CI, do not remove
  }

  // association choisie (cookie), sinon la première
  try {
    const id = (await cookies()).get(COOKIE_ASSO)?.value
    if (id && /^[0-9a-f-]{36}$/.test(id)) {
      const u = await prisma.user.findUnique({ where: { id } })
      if (u) return u
    }
  } catch {} // hors requête (scripts) : pas de cookie
  // sinon l'association principale, ou à défaut la plus ancienne (si la principale a été supprimée)
  return (
    (await prisma.user.findFirst({ where: { email: SELF_HOSTED_USER.email } })) ??
    (await prisma.user.findFirst({ orderBy: { createdAt: "asc" } }))
  )
})

export const getOrCreateSelfHostedUser = cache(async () => {
  return await prisma.user.upsert({
    where: { email: SELF_HOSTED_USER.email },
    update: SELF_HOSTED_USER,
    create: SELF_HOSTED_USER,
  })
})

export async function getOrCreateCloudUser(email: string, data: Prisma.UserCreateInput) {
  const user = await prisma.user.upsert({
    where: { email: email.toLowerCase() },
    update: data,
    create: data,
  })

  if (await isDatabaseEmpty(user.id)) {
    await createUserDefaults(user.id)
  }

  return user
}

export const getUserById = cache(async (id: string) => {
  return await prisma.user.findUnique({
    where: { id },
  })
})

export const getUserByEmail = cache(async (email: string) => {
  return await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
  })
})

export const getUserByStripeCustomerId = cache(async (customerId: string) => {
  return await prisma.user.findFirst({
    where: { stripeCustomerId: customerId },
  })
})

export function updateUser(userId: string, data: Prisma.UserUpdateInput) {
  return prisma.user.update({
    where: { id: userId },
    data,
  })
}
