// Nom de la pièce rangée : « AAAA-MM-JJ Fournisseur 63.05 CHF.pdf » (envoi : lib/cloud.ts).
import { Transaction } from "@/prisma/client"


export function nomTrie(t: Pick<Transaction, "issuedAt" | "merchant" | "name" | "total" | "currencyCode">, ext: string) {
  const date = (t.issuedAt ?? new Date()).toISOString().slice(0, 10)
  const qui = (t.merchant || t.name || "sans nom").replace(/[\\/:*?"<>|\n\r]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 50)
  const montant = t.total != null ? ` ${(t.total / 100).toFixed(2)} ${t.currencyCode || ""}`.trimEnd() : ""
  return `${date} ${qui}${montant}${ext.toLowerCase()}`
}
