// Plusieurs associations dans une même installation : une association = un « utilisateur » TaxHacker
// (toutes les données sont déjà séparées par userId). Le cookie th_asso dit laquelle est ouverte.
import { prisma } from "@/lib/db"
import { Prisma } from "@/prisma/client"
import { randomBytes } from "crypto"

export const COOKIE_ASSO = "th_asso"
export const nomAsso = (u: { businessName?: string | null; name?: string | null }) => u.businessName || u.name || "Association"

export const listerAssos = () =>
  prisma.user.findMany({ select: { id: true, name: true, businessName: true }, orderBy: { createdAt: "asc" } })

// nouvelle asso : reprend catégories, champs, devises et réglages (IA…) de celle d'où on vient, sans les dossiers ni les données
export async function creerAsso(nom: string, depuisId: string) {
  const u = await prisma.user.create({
    data: { email: `asso-${randomBytes(6).toString("hex")}@localhost`, name: nom, businessName: nom, membershipPlan: "unlimited" },
  })
  const sans = <T extends { id: string; userId: string }>(xs: T[]) => xs.map(({ id: _id, ...x }) => ({ ...x, userId: u.id }))
  const [cats, champs, devises, reglages] = await Promise.all([
    prisma.category.findMany({ where: { userId: depuisId } }),
    prisma.field.findMany({ where: { userId: depuisId } }),
    prisma.currency.findMany({ where: { userId: depuisId } }),
    prisma.setting.findMany({ where: { userId: depuisId, NOT: { code: { startsWith: "cloud_" } } } }),
  ])
  await prisma.category.createMany({ data: sans(cats) })
  await prisma.field.createMany({ data: sans(champs).map((f) => ({ ...f, options: f.options ?? Prisma.DbNull })) })
  await prisma.currency.createMany({ data: sans(devises) })
  await prisma.setting.createMany({ data: sans(reglages) })
  return u
}

// initiales pour l'icône d'onglet : « Tambour ni Trompette » → TnT
export const initiales = (nom: string) =>
  nom
    .split(/[\s'’-]+/)
    .filter(Boolean)
    .map((m) => (m.length <= 2 ? m[0].toLowerCase() : m[0].toUpperCase()))
    .join("")
    .slice(0, 4) || "€"
