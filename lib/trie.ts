// À la validation : copie renommée de la pièce dans data/trie/<année>/, envoyée ensuite au Drive/kDrive
// de l'association par rclone (voir scripts/trie-vers-cloud.sh sur le HP).
import { File, Transaction } from "@/prisma/client"
import { copyFile, mkdir } from "fs/promises"
import path from "path"

export const TRIE_PATH = path.resolve(process.env.TRIE_PATH || "./data/trie")

export function nomTrie(t: Pick<Transaction, "issuedAt" | "merchant" | "name" | "total" | "currencyCode">, ext: string) {
  const date = (t.issuedAt ?? new Date()).toISOString().slice(0, 10)
  const qui = (t.merchant || t.name || "sans nom").replace(/[\\/:*?"<>|\n\r]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 50)
  const montant = t.total != null ? ` ${(t.total / 100).toFixed(2)} ${t.currencyCode || ""}`.trimEnd() : ""
  return `${date} ${qui}${montant}${ext.toLowerCase()}`
}

export async function copierTrie(fullPath: string, file: File, t: Transaction) {
  const dossier = path.join(TRIE_PATH, String((t.issuedAt ?? new Date()).getFullYear()))
  await mkdir(dossier, { recursive: true })
  await copyFile(fullPath, path.join(dossier, nomTrie(t, path.extname(file.filename || fullPath))))
}
