"use server"

import { messageErreur } from "@/lib/utils"
import * as React from "react"
import { getCurrentUser, isSubscriptionExpired } from "@/lib/auth"
import {
  fullPathForFile,
  getUserPreviewsDirectory,
  getTransactionFileUploadPath,
  getUserUploadsDirectory,
  isEnoughStorageToUploadFile,
  safePathJoin,
} from "@/lib/files"
import { prisma } from "@/lib/db"
import { requestLLM } from "@/ai/providers/llmProvider"
import { getLLMSettings, getSettings } from "@/models/settings"
import { getAppData, setAppData } from "@/models/apps"
import { createFile } from "@/models/files"
import {
  createTransaction,
  updateTransactionFiles,
  TransactionData,
  findDuplicateTransaction,
} from "@/models/transactions"
import { Transaction, User } from "@/prisma/client"
import { renderToBuffer } from "@react-pdf/renderer"
import { randomUUID } from "crypto"
import { mkdir, readdir, rm, writeFile } from "fs/promises"
import { revalidatePath } from "next/cache"
import path from "path"
import { fromBuffer } from "pdf2pic"
import sharp from "sharp"
import { createElement } from "react"
import { InvoiceFormData } from "./components/invoice-page"
import { InvoicePDF } from "./components/invoice-pdf"
import { InvoiceTemplate } from "./default-templates"
import { DevisEnregistre, InvoiceAppData } from "./page"

export async function generateInvoicePDF(data: InvoiceFormData): Promise<Uint8Array> {
  const pdfElement = createElement(InvoicePDF, { data })
  const buffer = await renderToBuffer(pdfElement as unknown as React.ReactElement<Record<string, never>>)
  return new Uint8Array(buffer)
}

// Annexe d'une facture : ticket (image) ou PDF → une image JPEG par page, en data URL
export async function preparerPieceAction(
  form: FormData
): Promise<{ nom: string; pages: string[] } | { erreur: string }> {
  await getCurrentUser()
  const f = form.get("fichier")
  if (!(f instanceof File)) return { erreur: "Aucun fichier" }
  const buffer = Buffer.from(await f.arrayBuffer())
  const jpeg = async (b: Buffer) =>
    "data:image/jpeg;base64," +
    (
      await sharp(b)
        .rotate()
        .resize(1400, 2000, { fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#fff" })
        .jpeg({ quality: 80 })
        .toBuffer()
    ).toString("base64")
  try {
    if (f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")) {
      const conv = fromBuffer(buffer, {
        density: 150,
        format: "png",
        width: 1240,
        height: 1754,
        preserveAspectRatio: true,
      })
      const res = await conv.bulk(-1, { responseType: "buffer" })
      const pages = await Promise.all(res.filter((r) => r.buffer).map((r) => jpeg(r.buffer as Buffer)))
      return { nom: f.name, pages }
    }
    return { nom: f.name, pages: [await jpeg(buffer)] }
  } catch (e) {
    return { erreur: `${f.name} : ${e instanceof Error ? e.message : e}` }
  }
}

// Lecture IA d'une annexe : fournisseur, date, total et résumé d'une ligne, pour en faire une ligne de facture
export async function lirePieceAction(
  pages: string[]
): Promise<{ fournisseur: string; date: string; total: number; resume: string } | { erreur: string }> {
  const user = await getCurrentUser()
  const r = await requestLLM(getLLMSettings(await getSettings(user.id)), {
    prompt:
      "Voici un ticket de caisse ou une facture. Réponds en français. fournisseur : nom du magasin ou du fournisseur. " +
      "date : date d'achat au format AAAA-MM-JJ. total : montant total payé (nombre). " +
      "resume : une phrase courte qui dit ce qui a été acheté (ex. « Vis, chevilles et pinceaux »), sans prix.",
    schema: {
      type: "object",
      properties: {
        fournisseur: { type: "string" },
        date: { type: "string" },
        total: { type: "number" },
        resume: { type: "string" },
      },
      required: ["fournisseur", "date", "total", "resume"],
      additionalProperties: false,
    },
    attachments: pages.slice(0, 2).map((p, i) => ({
      filename: `page${i + 1}.jpg`,
      contentType: "image/jpeg",
      base64: p.replace(/^data:[^,]+,/, ""),
    })),
  })
  if (r.error) return { erreur: r.error }
  const o = r.output as Record<string, unknown>
  return {
    fournisseur: String(o.fournisseur ?? ""),
    date: String(o.date ?? ""),
    total: Number(o.total) || 0,
    resume: String(o.resume ?? ""),
  }
}

export async function addNewTemplateAction(user: User, template: InvoiceTemplate) {
  const appData = (await getAppData(user, "invoices")) as InvoiceAppData | null
  const updatedTemplates = [...(appData?.templates || []), template]
  const appDataResult = await setAppData(user, "invoices", { ...appData, templates: updatedTemplates })
  return { success: true, data: appDataResult }
}

export async function deleteTemplateAction(user: User, templateId: string) {
  const appData = (await getAppData(user, "invoices")) as InvoiceAppData | null
  if (!appData) return { success: false, error: "Aucune donnée trouvée" }

  const updatedTemplates = appData.templates.filter((t) => t.id !== templateId)
  const appDataResult = await setAppData(user, "invoices", { ...appData, templates: updatedTemplates })
  return { success: true, data: appDataResult }
}

// registre des devis : ajoute ou remplace (même id)
export async function enregistrerDevisAction(devis: DevisEnregistre) {
  const user = await getCurrentUser()
  const appData = ((await getAppData(user, "invoices")) as InvoiceAppData | null) || { templates: [] }
  const liste = [devis, ...(appData.devis || []).filter((d) => d.id !== devis.id)]
  await setAppData(user, "invoices", { ...appData, devis: liste })
  revalidatePath("/apps/invoices")
  return { success: true }
}

// Carnet de clients : ajoute (ou remonte en tête) un client, ou l'oublie. Même client = même première ligne.
export async function carnetClientAction(texte: string, oublier = false) {
  const user = await getCurrentUser()
  const t = texte.trim()
  if (!t) return { success: false }
  const appData = ((await getAppData(user, "invoices")) as InvoiceAppData | null) || { templates: [] }
  const cle = (c: string) => c.split("\n")[0].trim().toLowerCase()
  const autres = (appData.clients || []).filter((c) => cle(c) !== cle(t))
  await setAppData(user, "invoices", { ...appData, clients: oublier ? autres : [t, ...autres] })
  revalidatePath("/apps/invoices")
  return { success: true }
}

export async function modifierDevisAction(
  id: string,
  changement: { facture?: string; supprimer?: boolean },
  registre: "devis" | "factures" = "devis"
) {
  const user = await getCurrentUser()
  const appData = (await getAppData(user, "invoices")) as InvoiceAppData | null
  if (!appData?.[registre]) return { success: false }
  const liste = changement.supprimer
    ? appData[registre]!.filter((d) => d.id !== id)
    : appData[registre]!.map((d) => (d.id === id ? { ...d, ...changement } : d))
  await setAppData(user, "invoices", { ...appData, [registre]: liste })
  revalidatePath("/apps/invoices")
  return { success: true }
}

const totalFacture = (f: InvoiceFormData) => {
  const sous = f.items.reduce((s, i) => s + i.subtotal, 0)
  const taxes = f.additionalTaxes.reduce((s, t) => s + t.amount, 0)
  const frais = f.additionalFees.reduce((s, x) => s + x.amount, 0)
  return (f.taxIncluded ? sous : sous + taxes) + frais
}

const nomTransaction = (f: InvoiceFormData, sens: "recette" | "note_de_frais") =>
  `${sens === "note_de_frais" ? "Note de frais" : "Facture"} n° ${f.invoiceNumber || "sans numéro"}${f.objet ? " · " + f.objet : ""}`

// registre des factures : le formulaire (sans l'image QR, refaite à chaque fois) pour pouvoir la rouvrir
async function inscrireFacture(
  user: User,
  formData: InvoiceFormData,
  transactionId: string,
  fileId: string,
  sens: "recette" | "note_de_frais"
) {
  const appData = ((await getAppData(user, "invoices")) as InvoiceAppData | null) || { templates: [] }
  const entree: DevisEnregistre = {
    id: transactionId,
    numero: formData.invoiceNumber,
    client:
      ((sens === "note_de_frais" ? formData.companyDetails : formData.billTo).split("\n")[0] || "—") +
      (formData.objet ? " · " + formData.objet : ""),
    date: formData.date,
    total: totalFacture(formData),
    formData: { ...formData, qrBillImage: undefined },
    transactionId,
    fileId,
    sens,
  }
  await setAppData(user, "invoices", {
    ...appData,
    factures: [entree, ...(appData.factures || []).filter((f) => f.id !== transactionId)],
  })
}

// facture rouverte depuis le registre : même transaction, PDF réécrit à la même place
export async function mettreAJourFactureAction(
  id: string,
  formData: InvoiceFormData,
  sens: "recette" | "note_de_frais"
): Promise<{ success: boolean; error?: string }> {
  const user = await getCurrentUser()
  const appData = (await getAppData(user, "invoices")) as InvoiceAppData | null
  const entree = appData?.factures?.find((f) => f.id === id)
  const file = entree?.fileId ? await prisma.file.findFirst({ where: { id: entree.fileId, userId: user.id } }) : null
  const transaction = await prisma.transaction.findFirst({ where: { id, userId: user.id } })
  if (!entree || !file || !transaction) return { success: false, error: "La transaction ou son PDF n’existe plus." }

  const pdf = await generateInvoicePDF(formData)
  await writeFile(fullPathForFile(user, file), pdf)
  await prisma.file.update({
    where: { id: file.id },
    data: { metadata: { ...((file.metadata as object) || {}), size: pdf.length, lastModified: Date.now() } },
  })
  // aperçus en cache (<uuid>.<page>.<ext>) : à refaire
  const dossier = getUserPreviewsDirectory(user)
  const base = path.basename(file.path, path.extname(file.path)) + "."
  for (const n of await readdir(dossier).catch(() => [] as string[]))
    if (n.startsWith(base)) await rm(path.join(dossier, n), { force: true })

  await prisma.transaction.update({
    where: { id },
    data: {
      name: nomTransaction(formData, sens),
      merchant: (sens === "note_de_frais" ? formData.companyDetails : formData.billTo).split("\n")[0],
      total: Math.round(totalFacture(formData) * 100),
      currencyCode: formData.currency,
      issuedAt: new Date(formData.date),
    },
  })
  await inscrireFacture(user, formData, id, file.id, sens)
  revalidatePath("/apps/invoices")
  revalidatePath("/transactions")
  return { success: true }
}

// sens : « recette » = facture à un client (en attente de paiement) ;
// « note_de_frais » = quelqu'un facture l'association (dépense à rembourser)
export async function saveInvoiceAsTransactionAction(
  formData: InvoiceFormData,
  forceSave: boolean = false,
  sens: "recette" | "note_de_frais" = "recette"
): Promise<{
  success: boolean
  error?: string
  data?: Transaction
  duplicateData?: {
    existingTransaction: Transaction
    newTransactionData: Record<string, unknown>
  }
}> {
  try {
    const user = await getCurrentUser()

    // Generate PDF
    const pdfBuffer = await generateInvoicePDF(formData)

    // Calculate total amount from items
    const subtotal = formData.items.reduce((sum, item) => sum + item.subtotal, 0)
    const taxes = formData.additionalTaxes.reduce((sum, tax) => sum + tax.amount, 0)
    const fees = formData.additionalFees.reduce((sum, fee) => sum + fee.amount, 0)
    const totalAmount = (formData.taxIncluded ? subtotal : subtotal + taxes) + fees

    // Create transaction
    const rawTransactionData: TransactionData = {
      name: nomTransaction(formData, sens),
      merchant: `${(sens === "note_de_frais" ? formData.companyDetails : formData.billTo).split("\n")[0]}`,
      total: totalAmount * 100,
      currencyCode: formData.currency,
      issuedAt: new Date(formData.date),
      categoryCode: null,
      projectCode: null,
      type: sens === "note_de_frais" ? "expense" : "income",
      status: "pending",
    }

    // --- Deduplication Check ---
    if (!forceSave) {
      const existingTransaction = await findDuplicateTransaction(user.id, rawTransactionData)

      if (existingTransaction) {
        return {
          success: false,
          error: "DUPLICATE_FOUND",
          duplicateData: {
            existingTransaction: existingTransaction,
            newTransactionData: rawTransactionData,
          },
        }
      }
    }

    const transaction = await createTransaction(user.id, rawTransactionData)
    // facture émise : pas encore payée → « En attente » jusqu'à ce que le relevé la pointe
    await prisma.transaction.update({
      where: { id: transaction.id },
      data: sens === "note_de_frais" ? { aRembourser: true } : { enAttente: true },
    })

    // Check storage limits
    if (!isEnoughStorageToUploadFile(user, pdfBuffer.length)) {
      return {
        success: false,
        error: "Pas assez de place pour enregistrer le PDF",
      }
    }

    if (isSubscriptionExpired(user)) {
      return {
        success: false,
        error: "Abonnement expiré",
      }
    }

    // Save PDF file
    const fileUuid = randomUUID()
    const fileName = `invoice-${formData.invoiceNumber}.pdf`
    const relativeFilePath = getTransactionFileUploadPath(fileUuid, fileName, transaction)
    const userUploadsDirectory = getUserUploadsDirectory(user)
    const fullFilePath = safePathJoin(userUploadsDirectory, relativeFilePath)

    await mkdir(path.dirname(fullFilePath), { recursive: true })
    await writeFile(fullFilePath, pdfBuffer)

    // Create file record in database
    const fileRecord = await createFile(user.id, {
      id: fileUuid,
      filename: fileName,
      path: relativeFilePath,
      mimetype: "application/pdf",
      isReviewed: true,
      metadata: {
        size: pdfBuffer.length,
        lastModified: Date.now(),
      },
    })

    // Update transaction with the file ID
    await updateTransactionFiles(transaction.id, user.id, [fileRecord.id])
    await inscrireFacture(user, formData, transaction.id, fileRecord.id, sens)

    revalidatePath("/transactions")

    return { success: true, data: transaction }
  } catch (error) {
    console.error("Failed to save invoice as transaction:", error)
    return {
      success: false,
      error: `Facture non enregistrée : ${messageErreur(error)}`,
    }
  }
}
