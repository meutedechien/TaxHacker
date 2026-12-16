import { apprendreCarte } from "@/lib/cartes"
import { prisma } from "@/lib/db"
import { Field, Prisma, Transaction } from "@/prisma/client"
import { cache } from "react"
import { getFields } from "./fields"
import { deleteFile } from "./files"

export type TransactionData = {
  name?: string | null
  description?: string | null
  merchant?: string | null
  total?: number | null
  currencyCode?: string | null
  convertedTotal?: number | null
  convertedCurrencyCode?: string | null
  type?: string | null
  items?: TransactionData[] | undefined
  note?: string | null
  files?: string[] | undefined
  extra?: Record<string, unknown>
  categoryCode?: string | null
  projectCode?: string | null
  issuedAt?: Date | string | null
  text?: string | null
  [key: string]: unknown
}

export type TransactionFilters = {
  search?: string
  dateFrom?: string
  dateTo?: string
  ordering?: string
  categoryCode?: string
  projectCode?: string
  type?: string
  page?: number
}

export type TransactionPagination = {
  limit: number
  offset: number
}

export const getTransactions = cache(
  async (
    userId: string,
    filters?: TransactionFilters,
    pagination?: TransactionPagination
  ): Promise<{
    transactions: Transaction[]
    total: number
  }> => {
    const where: Prisma.TransactionWhereInput = { userId }
    let orderBy: Prisma.TransactionOrderByWithRelationInput = { issuedAt: "desc" }

    if (filters) {
      if (filters.search) {
        where.OR = [
          { name: { contains: filters.search, mode: "insensitive" } },
          { merchant: { contains: filters.search, mode: "insensitive" } },
          { description: { contains: filters.search, mode: "insensitive" } },
          { note: { contains: filters.search, mode: "insensitive" } },
          { text: { contains: filters.search, mode: "insensitive" } },
        ]
      }

      if (filters.dateFrom || filters.dateTo) {
        where.issuedAt = {
          gte: filters.dateFrom ? new Date(`${filters.dateFrom}T00:00:00.000Z`) : undefined,
          lte: filters.dateTo ? new Date(`${filters.dateTo}T23:59:59.999Z`) : undefined,
        }
      }

      if (filters.categoryCode) {
        where.categoryCode = filters.categoryCode
      }

      if (filters.projectCode) {
        where.projectCode = filters.projectCode
      }

      if (filters.type) {
        where.type = filters.type
      }

      if (filters.ordering) {
        const isDesc = filters.ordering.startsWith("-")
        const field = isDesc ? filters.ordering.slice(1) : filters.ordering
        orderBy = { [field]: isDesc ? "desc" : "asc" }
      }
    }

    if (pagination) {
      const total = await prisma.transaction.count({ where })
      const transactions = await prisma.transaction.findMany({
        where,
        include: {
          category: true,
          project: true,
        },
        orderBy,
        take: pagination?.limit,
        skip: pagination?.offset,
      })
      return { transactions, total }
    } else {
      const transactions = await prisma.transaction.findMany({
        where,
        include: {
          category: true,
          project: true,
        },
        orderBy,
      })
      return { transactions, total: transactions.length }
    }
  }
)

export const getTransactionById = cache(async (id: string, userId: string): Promise<Transaction | null> => {
  return await prisma.transaction.findUnique({
    where: { id, userId },
    include: {
      category: true,
      project: true,
    },
  })
})

export const getTransactionsByFileId = cache(async (fileId: string, userId: string): Promise<Transaction[]> => {
  return await prisma.transaction.findMany({
    where: { files: { array_contains: [fileId] }, userId },
  })
})

// --- 1. New Dedicated Deduplication Function ---
export const findDuplicateTransaction = async (userId: string, data: TransactionData) => {
  const { standard } = await splitTransactionDataExtraFields(data, userId)
  const currencyCode = standard.currencyCode || "USD"

  // même montant et devise, date à 3 jours près, quel que soit le fournisseur (« JUMBO » = « Jumbo Corsier »)
  if (standard.total && standard.issuedAt) {
    const jour = 24 * 3600 * 1000
    const date = new Date(standard.issuedAt as Date | string)
    const existingTransaction = await prisma.transaction.findFirst({
      where: {
        userId: userId,
        total: standard.total,
        currencyCode: currencyCode,
        issuedAt: { gte: new Date(date.getTime() - 3 * jour), lte: new Date(date.getTime() + 3 * jour) },
      },
    })

    return existingTransaction
  }

  return null
}

// une catégorie ou un projet qui n'existe pas (supprimé, renommé, catégorie par défaut périmée, code inventé par l'IA)
// ferait échouer l'enregistrement : on le laisse vide plutôt que de tout bloquer
async function sansCodesInconnus<T extends { categoryCode?: unknown; projectCode?: unknown }>(userId: string, d: T) {
  const [cat, proj] = await Promise.all([
    typeof d.categoryCode === "string" && d.categoryCode
      ? prisma.category.findFirst({ where: { userId, code: d.categoryCode }, select: { id: true } })
      : true,
    typeof d.projectCode === "string" && d.projectCode
      ? prisma.project.findFirst({ where: { userId, code: d.projectCode }, select: { id: true } })
      : true,
  ])
  // "" (liste laissée vide) viole aussi la clé étrangère : vide = aucun
  return {
    ...d,
    ...((!cat || d.categoryCode === "") && { categoryCode: null }),
    ...((!proj || d.projectCode === "") && { projectCode: null }),
  }
}

export const createTransaction = async (userId: string, data: TransactionData): Promise<Transaction> => {
  const { standard, extra } = await splitTransactionDataExtraFields(data, userId)
  await apprendreCarte(userId, extra)

  const newTransaction = await prisma.transaction.create({
    data: {
      ...(await sansCodesInconnus(userId, standard)),
      extra: extra,
      items: data.items as Prisma.InputJsonValue,
      userId,
    },
  })

  return newTransaction
}

export const updateTransaction = async (id: string, userId: string, data: TransactionData): Promise<Transaction> => {
  const { standard, extra } = await splitTransactionDataExtraFields(data, userId)
  await apprendreCarte(userId, extra)

  return await prisma.transaction.update({
    where: { id, userId },
    data: {
      ...(await sansCodesInconnus(userId, standard)),
      extra: extra,
      items: data.items ? (data.items as Prisma.InputJsonValue) : [],
    },
  })
}

export const updateTransactionFiles = async (id: string, userId: string, files: string[]): Promise<Transaction> => {
  return await prisma.transaction.update({
    where: { id, userId },
    data: { files },
  })
}

export const deleteTransaction = async (id: string, userId: string): Promise<Transaction | undefined> => {
  const transaction = await getTransactionById(id, userId)

  if (transaction) {
    const files = Array.isArray(transaction.files) ? transaction.files : []

    for (const fileId of files as string[]) {
      if ((await getTransactionsByFileId(fileId, userId)).length <= 1) {
        await deleteFile(fileId, userId)
      }
    }

    return await prisma.transaction.delete({
      where: { id, userId },
    })
  }
}

// une par une, pour supprimer aussi leurs fichiers (sinon orphelins, pris ensuite pour des doublons)
export const bulkDeleteTransactions = async (ids: string[], userId: string) => {
  let count = 0
  for (const id of ids) if (await deleteTransaction(id, userId)) count++
  return { count }
}

const splitTransactionDataExtraFields = async (
  data: TransactionData,
  userId: string
): Promise<{ standard: TransactionData; extra: Prisma.InputJsonValue }> => {
  const fields = await getFields(userId)
  const fieldMap = fields.reduce(
    (acc, field) => {
      acc[field.code] = field
      return acc
    },
    {} as Record<string, Field>
  )

  const standard: TransactionData = {}
  const extra: Record<string, unknown> = {}

  Object.entries(data).forEach(([key, value]) => {
    const fieldDef = fieldMap[key]
    if (fieldDef) {
      if (fieldDef.isExtra) {
        extra[key] = value
      } else {
        standard[key] = value
      }
    }
  })

  return { standard, extra: extra as Prisma.InputJsonValue }
}

// liste courte de toutes les transactions (menu « Corrigée par ») : « date · ▼/▲ montant · nom »
// ponytail: toutes d'un coup ; une recherche si elles deviennent des milliers
// lignes du relevé sans transaction aussi (id « ligne:<id> ») : la transaction est créée si on la choisit
export async function listeCourte(userId: string) {
  const t = await prisma.transaction.findMany({
    where: { userId },
    select: { id: true, issuedAt: true, name: true, total: true, currencyCode: true, type: true, correctionId: true },
    orderBy: { issuedAt: "desc" },
  })
  const lignes = await prisma.ligneBancaire.findMany({
    where: { userId, transactionId: null },
    select: { id: true, date: true, montant: true, devise: true, libelle: true },
  })
  const deLignes = lignes.map((l) => ({
    id: `ligne:${l.id}`,
    correctionId: null as string | null,
    total: Math.abs(l.montant),
    date: l.date.toISOString(),
    libelle: `${l.date.toLocaleDateString("fr-CH")} · ${l.montant < 0 ? "▲" : "▼"} ${(Math.abs(l.montant) / 100).toFixed(2)} ${l.devise} · ${l.libelle} (relevé)`,
  }))
  const deTx = t.map((x) => ({
    id: x.id,
    correctionId: x.correctionId,
    total: x.total || 0,
    date: x.issuedAt ? x.issuedAt.toISOString() : null,
    libelle: `${x.issuedAt ? x.issuedAt.toLocaleDateString("fr-CH") : "sans date"} · ${x.type === "income" ? "▼" : "▲"} ${((x.total || 0) / 100).toFixed(2)} ${x.currencyCode || "CHF"} · ${x.name || "sans nom"}`,
  }))
  return [...deTx, ...deLignes].sort((a, b) => (b.date || "").localeCompare(a.date || ""))
}
