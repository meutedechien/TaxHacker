// Dossiers cloud (Google Drive, kDrive…) par rclone, réglés dans Réglages › Dossiers cloud :
// - cloud_entree : tout fichier déposé est importé dans « À trier » et analysé (relevé toutes les 5 min par le cron) ;
// - cloud_trie   : à la validation, la pièce y est copiée renommée et retirée du dossier d'entrée.
// Accès (une fois par compte) : RCLONE_CONFIG=/app/data/rclone/rclone.conf.
import { analyserFichier } from "@/ai/analyze-file"
import { prisma } from "@/lib/db"
import { nomTrie } from "@/lib/trie"
import { ingestUnsortedFile } from "@/lib/uploads"
import { getSettings, updateSettings } from "@/models/settings"
import { File, Transaction, User } from "@/prisma/client"
import { execFile } from "child_process"
import path from "path"
import { promisify } from "util"

const exec = promisify(execFile)
const EXTENSIONS = [".pdf", ".jpg", ".jpeg", ".png", ".webp", ".heic", ".tif", ".tiff"]

async function rclone(args: string[]) {
  const { stdout } = await exec("rclone", args, { timeout: 5 * 60_000, maxBuffer: 100 * 1024 * 1024, encoding: "buffer" })
  return stdout
}

export async function listerRemotes(): Promise<string[]> {
  return (await rclone(["listremotes"])).toString().split("\n").filter(Boolean)
}

export async function listerDossiers(chemin: string): Promise<string[]> {
  const items = JSON.parse((await rclone(["lsjson", "--dirs-only", chemin])).toString()) as { Name: string }[]
  return items.map((i) => i.Name).sort((a, b) => a.localeCompare(b, "fr"))
}

const joindre = (dossier: string, nom: string) => (dossier.endsWith(":") ? dossier + nom : `${dossier.replace(/\/$/, "")}/${nom}`)

// Relève le dossier d'entrée : importe les nouveaux fichiers puis les analyse un par un.
export async function releverEntree(user: User): Promise<{ importes: number; refus: string[] }> {
  const settings = await getSettings(user.id)
  const entree = settings.cloud_entree
  if (!entree) return { importes: 0, refus: [] }
  // fichiers déjà refusés (doublons) : pas retéléchargés à chaque relevé
  const vus: string[] = JSON.parse(settings.cloud_deja_vus || "[]")
  const items = JSON.parse((await rclone(["lsjson", "--files-only", entree])).toString()) as { Name: string; MimeType: string }[]
  const nouveaux: File[] = []
  const refus: string[] = []
  for (const it of items) {
    if (!EXTENSIONS.includes(path.extname(it.Name).toLowerCase())) continue
    const source = joindre(entree, it.Name)
    if (vus.includes(source)) continue
    if (await prisma.file.findFirst({ where: { userId: user.id, metadata: { path: ["source"], equals: source } } })) continue
    try {
      const buffer = await rclone(["cat", source])
      nouveaux.push(await ingestUnsortedFile(user, { buffer, filename: it.Name, mimetype: it.MimeType, metadata: { source } }))
    } catch (e) {
      refus.push(e instanceof Error ? e.message : String(e))
      vus.push(source)
    }
  }
  if (refus.length) await updateSettings(user.id, "cloud_deja_vus", JSON.stringify(vus))
  for (const f of nouveaux) await analyserFichier(user, f).catch((e) => console.error("Analyse :", e))
  return { importes: nouveaux.length, refus }
}

// À la validation : copie renommée dans le dossier Trié, puis retrait du dossier d'entrée.
export async function envoyerTrie(userId: string, fullPath: string, file: File, t: Transaction) {
  const settings = await getSettings(userId)
  if (!settings.cloud_trie) return
  const annee = String((t.issuedAt ?? new Date()).getFullYear())
  const dest = joindre(settings.cloud_trie.replace("{annee}", annee), nomTrie(t, path.extname(file.filename || fullPath)))
  await rclone(["copyto", fullPath, dest])
  const source = (file.metadata as Record<string, unknown> | null)?.source
  if (typeof source === "string") await rclone(["deletefile", source])
}
