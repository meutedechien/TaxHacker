import { prisma } from "@/lib/db"
import { randomBytes, randomUUID } from "crypto"

// ids : ancien id → nouvel id. On ne garde jamais les ids de la sauvegarde, pour pouvoir la charger
// dans une autre association de la même machine (les ids sont uniques dans toute la base).
type Ids = Map<string, string>
const nouvel = (ids: Ids, ancien: string) => {
  const n = randomUUID()
  if (ancien) ids.set(ancien, n)
  return n
}

type BackupSetting = {
  filename: string
  model: any
  backup: (userId: string, row: any) => Record<string, any>
  restore: (userId: string, json: Record<string, any>, ids: Ids) => any
}

// Ordering is important here
export const MODEL_BACKUP: BackupSetting[] = [
  {
    filename: "settings.json",
    model: prisma.setting,
    backup: (userId: string, row: any) => {
      return {
        id: row.id,
        code: row.code,
        name: row.name,
        description: row.description,
        value: row.value,
      }
    },
    restore: (userId: string, json: any) => {
      return {
        code: json.code,
        name: json.name,
        description: json.description,
        // les réglages en JSON (règles, cartes…) sont relus comme objets par preprocessRowData : on les remet en texte
        value: json.value === null || typeof json.value === "string" ? json.value : JSON.stringify(json.value),
        user: {
          connect: {
            id: userId,
          },
        },
      }
    },
  },
  {
    filename: "currencies.json",
    model: prisma.currency,
    backup: (userId: string, row: any) => {
      return {
        id: row.id,
        code: row.code,
        name: row.name,
      }
    },
    restore: (userId: string, json: any) => {
      return {
        code: json.code,
        name: json.name,
        user: {
          connect: {
            id: userId,
          },
        },
      }
    },
  },
  {
    filename: "categories.json",
    model: prisma.category,
    backup: (userId: string, row: any) => {
      return {
        id: row.id,
        code: row.code,
        name: row.name,
        color: row.color,
        llm_prompt: row.llm_prompt,
        createdAt: row.createdAt,
      }
    },
    restore: (userId: string, json: any) => {
      return {
        code: json.code,
        name: json.name,
        color: json.color,
        llm_prompt: json.llm_prompt,
        createdAt: json.createdAt,
        user: {
          connect: {
            id: userId,
          },
        },
      }
    },
  },
  {
    filename: "projects.json",
    model: prisma.project,
    backup: (userId: string, row: any) => {
      return {
        id: row.id,
        code: row.code,
        name: row.name,
        color: row.color,
        llm_prompt: row.llm_prompt,
        createdAt: row.createdAt,
      }
    },
    restore: (userId: string, json: any) => {
      return {
        code: json.code,
        name: json.name,
        color: json.color,
        llm_prompt: json.llm_prompt,
        createdAt: json.createdAt,
        user: {
          connect: {
            id: userId,
          },
        },
      }
    },
  },
  {
    filename: "fields.json",
    model: prisma.field,
    backup: (userId: string, row: any) => {
      return {
        id: row.id,
        code: row.code,
        name: row.name,
        type: row.type,
        llm_prompt: row.llm_prompt,
        options: row.options,
        isVisibleInList: row.isVisibleInList,
        isVisibleInAnalysis: row.isVisibleInAnalysis,
        isRequired: row.isRequired,
        isExtra: row.isExtra,
      }
    },
    restore: (userId: string, json: any) => {
      return {
        code: json.code,
        name: json.name,
        type: json.type,
        llm_prompt: json.llm_prompt,
        options: json.options,
        isVisibleInList: json.isVisibleInList,
        isVisibleInAnalysis: json.isVisibleInAnalysis,
        isRequired: json.isRequired,
        isExtra: json.isExtra,
        user: {
          connect: {
            id: userId,
          },
        },
      }
    },
  },
  {
    filename: "files.json",
    model: prisma.file,
    backup: (userId: string, row: any) => {
      return {
        id: row.id,
        filename: row.filename,
        path: row.path,
        metadata: row.metadata,
        isReviewed: row.isReviewed,
        mimetype: row.mimetype,
        createdAt: row.createdAt,
      }
    },
    restore: (userId: string, json: any, ids: Ids) => {
      return {
        id: nouvel(ids, json.id),
        filename: json.filename,
        path: json.path ? json.path.replace(/^.*\/uploads\//, "") : "",
        metadata: json.metadata,
        isReviewed: json.isReviewed,
        mimetype: json.mimetype,
        user: {
          connect: {
            id: userId,
          },
        },
      }
    },
  },
  {
    filename: "membres.json",
    model: prisma.membre,
    backup: (userId: string, row: any) => {
      const { userId: _u, ...reste } = row
      return reste
    },
    // nouveau lien secret (jeton unique dans toute la base) : les liens des membres changent, leur code reste
    restore: (userId: string, json: any, ids: Ids) => ({
      id: nouvel(ids, json.id),
      userId,
      nom: json.nom,
      jeton: randomBytes(18).toString("base64url"),
      code: json.code,
      actif: json.actif ?? true,
      codeProvisoire: json.codeProvisoire ?? true,
    }),
  },
  {
    filename: "transactions.json",
    model: prisma.transaction,
    backup: (userId: string, row: any) => {
      const { userId: _u, ...reste } = row // tout, y compris en attente, remboursement, membre…
      return reste
    },
    restore: (userId: string, json: any, ids: Ids) => {
      return {
        id: nouvel(ids, json.id),
        name: json.name,
        description: json.description,
        merchant: json.merchant,
        total: json.total,
        currencyCode: json.currencyCode,
        convertedTotal: json.convertedTotal,
        convertedCurrencyCode: json.convertedCurrencyCode,
        type: json.type,
        items: json.items ?? [],
        note: json.note,
        files: Array.isArray(json.files) ? json.files.map((f: string) => ids.get(f) ?? f) : [],
        extra: json.extra ?? undefined,
        text: json.text,
        issuedAt: json.issuedAt,
        createdAt: json.createdAt ?? undefined,
        aRembourser: json.aRembourser ?? false,
        rembourseLe: json.rembourseLe ?? null,
        enAttente: json.enAttente ?? false,
        payeLe: json.payeLe ?? null,
        user: { connect: { id: userId } },
        // sans catégorie ou projet : pas de « connect » (sinon la transaction était perdue à la restauration)
        ...(json.categoryCode ? { category: { connect: { userId_code: { userId, code: json.categoryCode } } } } : {}),
        ...(json.projectCode ? { project: { connect: { userId_code: { userId, code: json.projectCode } } } } : {}),
        ...(json.membreId && ids.get(json.membreId) ? { membre: { connect: { id: ids.get(json.membreId) } } } : {}),
      }
    },
  },
  {
    filename: "lignes_bancaires.json",
    model: prisma.ligneBancaire,
    backup: (userId: string, row: any) => {
      const { userId: _u, ...reste } = row
      return reste
    },
    restore: (userId: string, json: any, ids: Ids) => ({
      id: nouvel(ids, json.id),
      userId,
      compte: json.compte,
      date: json.date,
      montant: json.montant,
      devise: json.devise,
      libelle: json.libelle,
      reference: json.reference,
      empreinte: json.empreinte,
      transactionId: json.transactionId ? (ids.get(json.transactionId) ?? null) : null,
      createdAt: json.createdAt ?? undefined,
    }),
  },
  {
    filename: "app_data.json",
    model: prisma.appData,
    backup: (userId: string, row: any) => ({ app: row.app, data: row.data }),
    restore: (userId: string, json: any) => ({ app: json.app, data: json.data, userId }),
  },
]

export async function modelToJSON(userId: string, backupSettings: BackupSetting): Promise<string> {
  const data = await backupSettings.model.findMany({ where: { userId } })

  if (!data || data.length === 0) {
    return "[]"
  }

  return JSON.stringify(
    data.map((row: any) => backupSettings.backup(userId, row)),
    null,
    2
  )
}

export async function modelFromJSON(
  userId: string,
  backupSettings: BackupSetting,
  jsonContent: string,
  ids: Ids = new Map()
): Promise<number> {
  if (!jsonContent) return 0

  try {
    const records = JSON.parse(jsonContent)

    if (!records || records.length === 0) {
      return 0
    }

    let insertedCount = 0
    for (const rawRecord of records) {
      const record = preprocessRowData(rawRecord)

      try {
        const data = await backupSettings.restore(userId, record, ids)
        await backupSettings.model.create({ data })
        insertedCount++ // seulement ce qui est vraiment entré
      } catch (error) {
        console.error(`Error importing record:`, error)
      }
    }

    return insertedCount
  } catch (error) {
    console.error(`Error parsing JSON content:`, error)
    return 0
  }
}

function preprocessRowData(row: Record<string, any>): Record<string, any> {
  const processedRow: Record<string, any> = {}

  for (const [key, value] of Object.entries(row)) {
    if (value === "" || value === "null" || value === undefined) {
      processedRow[key] = null
      continue
    }

    // Try to parse JSON for object fields
    if (typeof value === "string" && (value.startsWith("{") || value.startsWith("["))) {
      try {
        processedRow[key] = JSON.parse(value)
        continue
      } catch (_e) {
        // Not valid JSON, continue with normal processing
      }
    }

    // Handle dates (checking for ISO date format)
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z?$/.test(value)) {
      processedRow[key] = new Date(value)
      continue
    }

    // Handle numbers
    if (typeof value === "string" && !isNaN(Number(value)) && key !== "id" && !key.endsWith("Code")) {
      // Convert numbers but preserving string IDs
      processedRow[key] = Number(value)
      continue
    }

    // Default: keep as is
    processedRow[key] = value
  }

  return processedRow
}
