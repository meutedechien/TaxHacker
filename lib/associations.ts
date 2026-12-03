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
  const [cats, champs, devises, reglages] = await Promise.all([
    prisma.category.findMany({ where: { userId: depuisId } }),
    prisma.field.findMany({ where: { userId: depuisId } }),
    prisma.currency.findMany({ where: { userId: depuisId } }),
    prisma.setting.findMany({
      // pas ce qui est propre à l'asso d'origine : dossiers, cartes, mois validés, règles (libellés de SA banque)
      where: {
        userId: depuisId,
        NOT: [{ code: { startsWith: "cloud_" } }, { code: { in: ["known_cards", "releves_mois_valides", "releves_regles"] } }],
      },
    }),
  ])
  const userId = u.id
  await prisma.category.createMany({ data: cats.map(({ id: _i, ...c }) => ({ ...c, userId })) })
  await prisma.field.createMany({ data: champs.map(({ id: _i, ...f }) => ({ ...f, userId, options: f.options ?? Prisma.DbNull })) })
  await prisma.currency.createMany({ data: devises.map(({ id: _i, ...d }) => ({ ...d, userId })) })
  await prisma.setting.createMany({ data: reglages.map(({ id: _i, ...r }) => ({ ...r, userId })) })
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
