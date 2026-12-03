"use server"

import { ActionState } from "@/lib/actions"
import { getCurrentUser } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { getUserUploadsDirectory, safePathJoin } from "@/lib/files"
import { MODEL_BACKUP, modelFromJSON } from "@/models/backups"
import { DEFAULT_CATEGORIES, DEFAULT_CURRENCIES, DEFAULT_FIELDS, DEFAULT_SETTINGS } from "@/models/defaults"
import fs from "fs/promises"
import JSZip from "jszip"
import path from "path"
import { redirect } from "next/navigation"
import { cookies } from "next/headers"
import { COOKIE_ASSO } from "@/lib/associations"

const SUPPORTED_BACKUP_VERSIONS = ["1.0"]
const REMOVE_EXISTING_DATA = true
const MAX_BACKUP_SIZE = 256 * 1024 * 1024 // 256MB

type BackupRestoreResult = {
  counters: Record<string, number>
}

export async function restoreBackupAction(
  _prevState: ActionState<BackupRestoreResult> | null,
  formData: FormData
): Promise<ActionState<BackupRestoreResult>> {
  const user = await getCurrentUser()
  const userUploadsDirectory = getUserUploadsDirectory(user)
  const file = formData.get("file") as File

  if (!file || file.size === 0) {
    return { success: false, error: "Aucun fichier fourni" }
  }

  if (file.size > MAX_BACKUP_SIZE) {
    return { success: false, error: `Archive trop grosse (maximum ${MAX_BACKUP_SIZE / 1024 / 1024} Mo)` }
  }

  // Read zip archive
  let zip: JSZip
  try {
    const fileBuffer = await file.arrayBuffer()
    const fileData = Buffer.from(fileBuffer)
    zip = await JSZip.loadAsync(fileData)
  } catch (error) {
    return { success: false, error: "Archive ZIP illisible : " + (error as Error).message }
  }

  // Check metadata and start restoring
  try {
    const metadataFile = zip.file("data/metadata.json")
    if (metadataFile) {
      const metadataContent = await metadataFile.async("string")
      try {
        const metadata = JSON.parse(metadataContent)
        if (!metadata.version || !SUPPORTED_BACKUP_VERSIONS.includes(metadata.version)) {
          return {
            success: false,
            error: `Version de sauvegarde incompatible : ${
              metadata.version || "unknown"
            }. Supported versions: ${SUPPORTED_BACKUP_VERSIONS.join(", ")}`,
          }
        }
        console.log(`Restoring backup version ${metadata.version} created at ${metadata.timestamp}`)
      } catch (error) {
        console.warn("Could not parse backup metadata:", error)
      }
    } else {
      console.warn("No metadata found in backup, assuming legacy format")
    }

    // Remove existing data
    if (REMOVE_EXISTING_DATA) {
      await cleanupUserTables(user.id)
      await fs.rm(userUploadsDirectory, { recursive: true, force: true })
    }

    const counters: Record<string, number> = {}
    const ids = new Map<string, string>() // anciens ids → nouveaux (fichiers, membres, transactions)

    // profil de l'association (nom, adresse, coordonnées bancaires, logo) ; l'e-mail interne ne change pas
    const profil = zip.file("data/profile.json")
    if (profil) {
      try {
        const p = JSON.parse(await profil.async("string"))
        await prisma.user.update({
          where: { id: user.id },
          data: {
            name: p.name || undefined,
            businessName: p.businessName ?? undefined,
            businessAddress: p.businessAddress ?? undefined,
            businessBankDetails: p.businessBankDetails ?? undefined,
            businessLogo: p.businessLogo ?? undefined,
            avatar: p.avatar ?? undefined,
          },
        })
        counters["profile.json"] = 1
      } catch (error) {
        console.error("Profil non restauré :", error)
      }
    }

    // Restore tables
    for (const backup of MODEL_BACKUP) {
      try {
        const jsonFile = zip.file(`data/${backup.filename}`)
        if (jsonFile) {
          const jsonContent = await jsonFile.async("string")
          const restoredCount = await modelFromJSON(user.id, backup, jsonContent, ids)
          console.log(`Restored ${restoredCount} records from ${backup.filename}`)
          counters[backup.filename] = restoredCount
        }
      } catch (error) {
        console.error(`Error restoring model from ${backup.filename}:`, error)
      }
    }

    // Restore files
    try {
      let restoredFilesCount = 0
      const files = await prisma.file.findMany({
        where: {
          userId: user.id,
        },
      })

      const userUploadsDirectory = getUserUploadsDirectory(user)

      for (const file of files) {
        const filePathWithoutPrefix = path.normalize(file.path.replace(/^.*\/uploads\//, ""))
        const zipFilePath = path.join("data/uploads", filePathWithoutPrefix)
        const zipFile = zip.file(zipFilePath)
        if (!zipFile) {
          console.log(`File ${file.path} not found in backup`)
          continue
        }

        const fileContents = await zipFile.async("nodebuffer")
        const fullFilePath = safePathJoin(userUploadsDirectory, filePathWithoutPrefix)
        if (!fullFilePath.startsWith(path.normalize(userUploadsDirectory))) {
          console.error(`Attempted path traversal detected for file ${file.path}`)
          continue
        }

        try {
          await fs.mkdir(path.dirname(fullFilePath), { recursive: true })
          await fs.writeFile(fullFilePath, fileContents)
          restoredFilesCount++
        } catch (error) {
          console.error(`Error writing file ${fullFilePath}:`, error)
          continue
        }

        await prisma.file.update({
          where: { id: file.id },
          data: {
            path: filePathWithoutPrefix,
          },
        })
      }
      // images du profil (logo, avatar) : dans uploads/static, hors de la table des fichiers
      for (const [nom, entree] of Object.entries(zip.files)) {
        if (entree.dir || !nom.startsWith("data/uploads/static/")) continue
        const relatif = path.normalize(nom.slice("data/uploads/".length))
        const cible = safePathJoin(userUploadsDirectory, relatif)
        if (!cible.startsWith(path.normalize(userUploadsDirectory))) continue
        await fs.mkdir(path.dirname(cible), { recursive: true })
        await fs.writeFile(cible, await entree.async("nodebuffer"))
      }
      counters["Uploaded attachments"] = restoredFilesCount
    } catch (error) {
      console.error("Error restoring uploaded files:", error)
      return {
        success: false,
        error: `Erreur en restaurant les pièces jointes : ${error instanceof Error ? error.message : String(error)}`,
      }
    }

    return { success: true, data: { counters } }
  } catch (error) {
    console.error("Error restoring from backup:", error)
    return {
      success: false,
      error: `Erreur de restauration : ${error instanceof Error ? error.message : String(error)}`,
    }
  }
}

async function cleanupUserTables(userId: string) {
  // Delete in reverse order to handle foreign key constraints
  for (const { model } of [...MODEL_BACKUP].reverse()) {
    try {
      await model.deleteMany({ where: { userId } })
    } catch (error) {
      console.error(`Error clearing table:`, error)
    }
  }
}

export async function resetLLMSettingsAction() {
  const user = await getCurrentUser()
  const llmSettings = DEFAULT_SETTINGS.filter((setting) => setting.code === "prompt_analyse_new_file")

  for (const setting of llmSettings) {
    await prisma.setting.upsert({
      where: { userId_code: { code: setting.code, userId: user.id } },
      update: { value: setting.value },
      create: { ...setting, userId: user.id },
    })
  }

  redirect("/settings/backups")
}

export async function resetFieldsAndCategoriesAction() {
  const user = await getCurrentUser()

  for (const category of DEFAULT_CATEGORIES) {
    await prisma.category.upsert({
      where: { userId_code: { code: category.code, userId: user.id } },
      update: { name: category.name, color: category.color, llm_prompt: category.llm_prompt, createdAt: new Date() },
      create: { ...category, userId: user.id, createdAt: new Date() },
    })
  }
  await prisma.category.deleteMany({
    where: { userId: user.id, code: { notIn: DEFAULT_CATEGORIES.map((category) => category.code) } },
  })

  for (const currency of DEFAULT_CURRENCIES) {
    await prisma.currency.upsert({
      where: { userId_code: { code: currency.code, userId: user.id } },
      update: { name: currency.name },
      create: { ...currency, userId: user.id },
    })
  }
  await prisma.currency.deleteMany({
    where: { userId: user.id, code: { notIn: DEFAULT_CURRENCIES.map((currency) => currency.code) } },
  })

  for (const field of DEFAULT_FIELDS) {
    await prisma.field.upsert({
      where: { userId_code: { code: field.code, userId: user.id } },
      update: {
        name: field.name,
        type: field.type,
        llm_prompt: field.llm_prompt,
        createdAt: new Date(),
        isVisibleInList: field.isVisibleInList,
        isVisibleInAnalysis: field.isVisibleInAnalysis,
        isRequired: field.isRequired,
        isExtra: field.isExtra,
      },
      create: { ...field, userId: user.id, createdAt: new Date() },
    })
  }
  await prisma.field.deleteMany({
    where: { userId: user.id, code: { notIn: DEFAULT_FIELDS.map((field) => field.code) } },
  })

  redirect("/settings/backups")
}

// ce que la suppression emportera (affiché dans l'avertissement)
export async function bilanAssoAction() {
  const user = await getCurrentUser()
  const w = { where: { userId: user.id } }
  const [transactions, fichiers, lignes] = await Promise.all([
    prisma.transaction.count(w),
    prisma.file.count(w),
    prisma.ligneBancaire.count(w),
  ])
  return { nom: user.businessName || user.name || "SUPPRIMER", transactions, fichiers, lignes }
}

// supprime l'association ouverte : base (en cascade) + dossier de ses fichiers ; puis ouvre une autre asso, ou l'intro
export async function supprimerAssoAction(confirmation: string) {
  const user = await getCurrentUser()
  const nom = user.businessName || user.name || "SUPPRIMER"
  if (confirmation.trim() !== nom.trim()) return { erreur: "Le nom tapé ne correspond pas : rien n’a été supprimé." }

  await prisma.user.delete({ where: { id: user.id } })
  await fs.rm(getUserUploadsDirectory(user), { recursive: true, force: true })

  const suivante = await prisma.user.findFirst({ orderBy: { createdAt: "asc" } })
  const jar = await cookies()
  if (suivante)
    jar.set(COOKIE_ASSO, suivante.id, { httpOnly: true, sameSite: "lax", maxAge: 365 * 24 * 3600, path: "/" })
  else jar.delete(COOKIE_ASSO)
  redirect(suivante ? "/dashboard" : "/self-hosted")
}
