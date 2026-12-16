"use server"

import { messageErreur } from "@/lib/utils"
import { transactionFormSchema } from "@/forms/transactions"
import { ActionState } from "@/lib/actions"
import { getCurrentUser, isSubscriptionExpired } from "@/lib/auth"
import {
  getDirectorySize,
  getTransactionFileUploadPath,
  getUserUploadsDirectory,
  isEnoughStorageToUploadFile,
  safePathJoin,
} from "@/lib/files"
import { updateField } from "@/models/fields"
import { createFile, deleteFile } from "@/models/files"
import {
  bulkDeleteTransactions,
  createTransaction,
  deleteTransaction,
  getTransactionById,
  updateTransaction,
  updateTransactionFiles,
  findDuplicateTransaction,
} from "@/models/transactions"
import { updateUser } from "@/models/users"
import { prisma } from "@/lib/db"
import { Transaction } from "@/prisma/client"
import { randomUUID } from "crypto"
import { transactionDepuisLigne } from "@/models/releves"
import { mkdir, writeFile } from "fs/promises"
import { revalidatePath } from "next/cache"
import path from "path"

export async function createTransactionAction(
  _prevState: ActionState<Transaction> | null,
  formData: FormData
): Promise<ActionState<Transaction>> {
  try {
    const user = await getCurrentUser()
    const validatedForm = transactionFormSchema.safeParse(Object.fromEntries(formData.entries()))

    if (!validatedForm.success) {
      return { success: false, error: messageErreur(validatedForm.error) }
    }

    const forceSave = formData.get("forceSave") === "true"
    const transactionData = validatedForm.data

    // --- Perform the deduplication check FIRST ---
    if (!forceSave) {
      const existingTransaction = await findDuplicateTransaction(user.id, transactionData)

      if (existingTransaction) {
        return {
          success: false,
          error: "DUPLICATE_FOUND",
          duplicateData: {
            existingTransaction: existingTransaction,
            newTransactionData: transactionData,
            resumeIndex: 0,
          },
        }
      }
    }

    const newTransaction = await createTransaction(user.id, transactionData)

    revalidatePath("/transactions")
    return { success: true, data: newTransaction }
  } catch (error) {
    console.error("Failed to create transaction:", error)
    return { success: false, error: "Impossible de créer la transaction : " + messageErreur(error) }
  }
}

export async function saveTransactionAction(
  _prevState: ActionState<Transaction> | null,
  formData: FormData
): Promise<ActionState<Transaction>> {
  try {
    const user = await getCurrentUser()
    const transactionId = formData.get("transactionId") as string
    const validatedForm = transactionFormSchema.safeParse(Object.fromEntries(formData.entries()))

    if (!validatedForm.success) {
      return { success: false, error: messageErreur(validatedForm.error) }
    }

    let transaction = await updateTransaction(transactionId, user.id, validatedForm.data)
    if (formData.get("enAttenteChamp")) {
      const enAttente = formData.get("enAttente") === "1"
      if (enAttente !== transaction.enAttente)
        transaction = await prisma.transaction.update({
          where: { id: transaction.id },
          data: { enAttente, payeLe: enAttente ? null : new Date() },
        })
    }

    revalidatePath("/transactions")
    return { success: true, data: transaction }
  } catch (error) {
    console.error("Failed to update transaction:", error)
    return { success: false, error: "Impossible d’enregistrer la transaction : " + messageErreur(error) }
  }
}

export async function deleteTransactionAction(
  _prevState: ActionState<Transaction> | null,
  transactionId: string
): Promise<ActionState<Transaction>> {
  try {
    const user = await getCurrentUser()
    const transaction = await getTransactionById(transactionId, user.id)
    if (!transaction) throw new Error("Transaction introuvable")

    await deleteTransaction(transaction.id, user.id)

    revalidatePath("/transactions")

    return { success: true, data: transaction }
  } catch (error) {
    console.error("Failed to delete transaction:", error)
    return { success: false, error: "Impossible de supprimer la transaction : " + messageErreur(error) }
  }
}

export async function deleteTransactionFileAction(
  transactionId: string,
  fileId: string
): Promise<ActionState<Transaction>> {
  if (!fileId || !transactionId) {
    return { success: false, error: "Fichier et transaction requis" }
  }

  const user = await getCurrentUser()
  const transaction = await getTransactionById(transactionId, user.id)
  if (!transaction) {
    return { success: false, error: "Transaction introuvable" }
  }

  await updateTransactionFiles(
    transactionId,
    user.id,
    transaction.files ? (transaction.files as string[]).filter((id) => id !== fileId) : []
  )

  await deleteFile(fileId, user.id)

  // Update user storage used
  const storageUsed = await getDirectorySize(getUserUploadsDirectory(user))
  await updateUser(user.id, { storageUsed })

  revalidatePath(`/transactions/${transactionId}`)
  return { success: true, data: transaction }
}

export async function uploadTransactionFilesAction(formData: FormData): Promise<ActionState<Transaction>> {
  try {
    const transactionId = formData.get("transactionId") as string
    const files = formData.getAll("files") as File[]

    if (!files || !transactionId) {
      return { success: false, error: "Aucun fichier ni transaction" }
    }

    const user = await getCurrentUser()
    const transaction = await getTransactionById(transactionId, user.id)
    if (!transaction) {
      return { success: false, error: "Transaction introuvable" }
    }

    const userUploadsDirectory = getUserUploadsDirectory(user)

    // Check limits
    const totalFileSize = files.reduce((acc, file) => acc + file.size, 0)
    if (!isEnoughStorageToUploadFile(user, totalFileSize)) {
      return { success: false, error: `Plus assez de place pour ces fichiers` }
    }

    if (isSubscriptionExpired(user)) {
      return {
        success: false,
        error: "Abonnement expiré",
      }
    }

    const fileRecords = await Promise.all(
      files.map(async (file) => {
        const fileUuid = randomUUID()
        const relativeFilePath = getTransactionFileUploadPath(fileUuid, file.name, transaction)
        const arrayBuffer = await file.arrayBuffer()
        const buffer = Buffer.from(arrayBuffer)

        const fullFilePath = safePathJoin(userUploadsDirectory, relativeFilePath)
        await mkdir(path.dirname(fullFilePath), { recursive: true })

        await writeFile(fullFilePath, buffer)

        // Create file record in database
        const fileRecord = await createFile(user.id, {
          id: fileUuid,
          filename: file.name,
          path: relativeFilePath,
          mimetype: file.type,
          isReviewed: true,
          metadata: {
            size: file.size,
            lastModified: file.lastModified,
          },
        })

        return fileRecord
      })
    )

    // Update invoice with the new file ID
    await updateTransactionFiles(
      transactionId,
      user.id,
      transaction.files
        ? [...(transaction.files as string[]), ...fileRecords.map((file) => file.id)]
        : fileRecords.map((file) => file.id)
    )

    // Update user storage used
    const storageUsed = await getDirectorySize(getUserUploadsDirectory(user))
    await updateUser(user.id, { storageUsed })

    revalidatePath(`/transactions/${transactionId}`)
    return { success: true }
  } catch (error) {
    console.error("Upload error:", error)
    return { success: false, error: `Envoi du fichier raté : ${messageErreur(error)}` }
  }
}

export async function bulkDeleteTransactionsAction(transactionIds: string[]) {
  try {
    const user = await getCurrentUser()
    await bulkDeleteTransactions(transactionIds, user.id)
    revalidatePath("/transactions")
    return { success: true }
  } catch (error) {
    console.error("Failed to delete transactions:", error)
    return { success: false, error: "Impossible de supprimer les transactions : " + messageErreur(error) }
  }
}

export async function updateFieldVisibilityAction(fieldCode: string, isVisible: boolean) {
  try {
    const user = await getCurrentUser()
    await updateField(user.id, fieldCode, {
      isVisibleInList: isVisible,
    })
    return { success: true }
  } catch (error) {
    console.error("Failed to update field visibility:", error)
    return { success: false, error: "Impossible de changer l’affichage du champ" }
  }
}

// erreur signalée sur une transaction : commentaire (null = pas d'erreur), rectifiée, transaction qui la corrige
// ligne du relevé sans transaction : on la crée d'abord. Erreur signalée → catégorie « ⚠ Erreur » (créée au besoin), sans projet.
export async function erreurAction(
  transactionId: string | null,
  d: { erreur: string | null; corrigee: boolean; correctionId: string | null },
  ligneId: string | null = null
) {
  const user = await getCurrentUser()
  if (!transactionId && ligneId)
    transactionId = await transactionDepuisLigne(user.id, ligneId, "erreur signalée depuis le relevé")
  if (!transactionId) return { ok: false }
  if (d.correctionId?.startsWith("ligne:"))
    d.correctionId = await transactionDepuisLigne(user.id, d.correctionId.slice(6), "correction d'une erreur")
  const avant = await prisma.transaction.findFirst({ where: { id: transactionId, userId: user.id } })
  if (!avant) return { ok: false }
  if (d.erreur !== null && !(await prisma.category.findFirst({ where: { userId: user.id, code: "erreur" } })))
    await prisma.category.create({
      data: { id: randomUUID(), userId: user.id, code: "erreur", name: "⚠ Erreur", color: "#000000" },
    })
  await prisma.transaction.update({
    where: { id: transactionId },
    data: {
      erreur: d.erreur === null ? null : d.erreur.trim(),
      erreurCorrigee: d.erreur !== null && d.corrigee,
      correctionId: d.erreur !== null && d.correctionId ? d.correctionId : null,
      ...(d.erreur !== null
        ? { categoryCode: "erreur", projectCode: null }
        : avant.categoryCode === "erreur"
          ? { categoryCode: null }
          : {}),
    },
  })
  revalidatePath("/transactions")
  revalidatePath(`/transactions/${transactionId}`)
  revalidatePath("/releves")
  return { ok: true }
}
