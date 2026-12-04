// QR-facture suisse (norme SIX) fabriquée dans le navigateur avec swissqrbill, puis
// transformée en image pour le PDF (le navigateur a les polices, le serveur non).
import { SwissQRBill } from "swissqrbill/svg"
import type { InvoiceFormData } from "./components/invoice-page"

const IBAN = /\b(?:CH|LI)\d{2}(?:\s?[0-9A-Z]{4}){4}\s?[0-9A-Z]\b/i

export type QRAddress = { name: string; address: string; zip: string; city: string; country: string }

// « Nom\nRue 12\n1800 Vevey » → adresse structurée ; null si la ligne NPA + ville manque.
export function parseAddress(text: string): QRAddress | null {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
  const i = lines.findIndex((l) => /^(?:CH-)?\d{4}\s+\S/.test(l))
  if (i < 2) return null
  const [, zip, city] = lines[i].match(/^(?:CH-)?(\d{4})\s+(.+)$/)!
  return {
    name: lines[0].slice(0, 70),
    address: lines[i - 1].slice(0, 70),
    zip,
    city: city.slice(0, 35),
    country: "CH",
  }
}

export function findIban(text: string): string | null {
  return text.match(IBAN)?.[0].replace(/\s/g, "").toUpperCase() ?? null
}

export function invoiceTotal(d: InvoiceFormData): number {
  const subtotal = d.items.reduce((s, i) => s + i.subtotal, 0)
  const taxes = d.additionalTaxes.reduce((s, t) => s + t.amount, 0)
  const fees = d.additionalFees.reduce((s, f) => s + f.amount, 0)
  return (d.taxIncluded ? subtotal : subtotal + taxes) + fees
}

// Ce qui manque pour faire la QR-facture (vide = tout est bon).
export function qrBillProblem(d: InvoiceFormData): string {
  const iban = findIban(`${d.bankDetails}\n${d.companyDetails}`)
  if (!iban) return "IBAN suisse introuvable dans les coordonnées bancaires"
  // QR-IBAN (IID 30000–31999) : il faudrait une référence QR, pas gérée ici
  if (/^3[01]\d{3}$/.test(iban.slice(4, 9))) return "c'est un QR-IBAN : utilise ton IBAN normal"
  if (!parseAddress(d.companyDetails))
    return "« Facturé par » doit contenir : nom, rue et numéro, NPA et ville (une ligne chacun)"
  if (!["CHF", "EUR"].includes(d.currency)) return "la QR-facture n'accepte que CHF ou EUR"
  return ""
}

export async function qrBillImage(d: InvoiceFormData): Promise<string> {
  const total = Math.round(invoiceTotal(d) * 100) / 100
  const creditor = parseAddress(d.companyDetails)!
  const debtor = parseAddress(d.billTo) ?? undefined // sinon : cadre vide à remplir à la main
  const bill = new SwissQRBill(
    {
      amount: total > 0 ? total : undefined,
      currency: d.currency as "CHF" | "EUR",
      creditor: { ...creditor, account: findIban(`${d.bankDetails}\n${d.companyDetails}`)! },
      debtor,
      message: d.invoiceNumber ? `Facture ${d.invoiceNumber}`.slice(0, 140) : undefined,
    },
    { language: "FR" }
  )
  const svg = bill.toString()
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await img.decode()
  // 300 dpi : 210 × 105 mm = 2480 × 1240 px
  const canvas = document.createElement("canvas")
  canvas.width = 2480
  canvas.height = 1240
  const ctx = canvas.getContext("2d")!
  ctx.fillStyle = "#fff"
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL("image/png")
}

// Ajoute l'image du bulletin aux données de la facture (ou lève une erreur lisible).
export async function withQrBill(d: InvoiceFormData): Promise<InvoiceFormData> {
  if (d.qrBill === false) return { ...d, qrBillImage: null }
  const problem = qrBillProblem(d)
  if (problem) throw new Error(`QR-facture impossible : ${problem}. Corrige-le ou décoche « QR-facture ».`)
  return { ...d, qrBillImage: await qrBillImage(d) }
}
