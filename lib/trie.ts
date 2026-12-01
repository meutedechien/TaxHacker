// Nom de la pièce rangée, d'après un modèle réglable (Réglages › Dossiers) ; envoi : lib/cloud.ts.
import type { Transaction } from "@/prisma/client"

export const MODELE_DEFAUT = "{date} {fournisseur} {montant} {devise}"

export type InfosNom = Pick<Transaction, "issuedAt" | "merchant" | "name" | "total" | "currencyCode" | "description"> & {
  categorie?: string
  projet?: string
}

export function nomTrie(t: InfosNom, ext: string, modele = MODELE_DEFAUT) {
  const d = t.issuedAt ?? new Date()
  const iso = d.toISOString().slice(0, 10)
  const v: Record<string, string> = {
    date: iso,
    annee: iso.slice(0, 4),
    mois: iso.slice(5, 7),
    jour: iso.slice(8, 10),
    fournisseur: t.merchant || "",
    nom: t.name || "",
    description: t.description || "",
    montant: t.total != null ? (t.total / 100).toFixed(2) : "",
    devise: t.currencyCode || "",
    categorie: t.categorie || "",
    projet: t.projet || "",
  }
  const nom = (modele || MODELE_DEFAUT)
    .replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m)
    .replace(/[\\/:*?"<>|\n\r]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120)
  return (nom || "sans nom") + ext.toLowerCase()
}
