// Dossiers d'import et de rangement (Google Drive, kDrive ou dossier local du HP) par rclone, Réglages › Dossiers :
// - cloud_entree : tout fichier déposé est importé dans « À trier » et analysé (relevé toutes les 5 min par le cron) ;
//   cloud_entree_sous = "1" : sous-dossiers compris (sauf le dossier Trié) ;
// - cloud_trie   : à la validation, la pièce y est copiée renommée (modèle cloud_nom) et retirée du dossier d'entrée.
// Accès (une fois par compte) : RCLONE_CONFIG=/app/data/rclone/rclone.conf.
import { analyserFichier } from "@/ai/analyze-file"
import { prisma } from "@/lib/db"
import { fullPathForFile } from "@/lib/files"
import { MODELE_DEFAUT, nomTrie } from "@/lib/trie"
import { ingestUnsortedFile } from "@/lib/uploads"
import { getSettings, updateSettings } from "@/models/settings"
import { File, Transaction, User } from "@/prisma/client"
import { execFile } from "child_process"
import path from "path"
import { promisify } from "util"

const exec = promisify(execFile)
const EXTENSIONS = [".pdf", ".jpg", ".jpeg", ".png", ".webp", ".heic", ".tif", ".tiff"]

async function rclone(args: string[]) {
  const { stdout } = await exec("rclone", args, {
    timeout: 5 * 60_000,
    maxBuffer: 100 * 1024 * 1024,
    encoding: "buffer",
  })
  return stdout
}

// Dossier local du HP (~/taxhacker/data/dossiers), en plus des comptes Drive/kDrive.
export const LOCAL = "/app/data/dossiers"

export async function listerRemotes(): Promise<string[]> {
  return [...(await rclone(["listremotes"])).toString().split("\n").filter(Boolean), LOCAL]
}

// ponytail: cache en mémoire 10 min (Google répond en 1-2 s, plus quand il ralentit) ; vidé au redémarrage
const cache = new Map<string, { t: number; liste: string[] }>()
export async function listerDossiers(chemin: string): Promise<string[]> {
  const c = cache.get(chemin)
  if (c && Date.now() - c.t < 10 * 60_000) return c.liste
  const items = JSON.parse((await rclone(["lsjson", "--dirs-only", chemin])).toString()) as { Name: string }[]
  const liste = items.map((i) => i.Name).sort((a, b) => a.localeCompare(b, "fr"))
  cache.set(chemin, { t: Date.now(), liste })
  return liste
}

const joindre = (dossier: string, nom: string) =>
  dossier.endsWith(":") ? dossier + nom : `${dossier.replace(/\/$/, "")}/${nom}`

// Relève le dossier d'entrée : importe les nouveaux fichiers puis les analyse un par un.
export async function releverEntree(
  user: User,
  analyseEnFond = false
): Promise<{ importes: number; refus: string[]; ignores: number }> {
  const settings = await getSettings(user.id)
  const entree = settings.cloud_entree
  if (!entree) return { importes: 0, refus: [], ignores: 0 }
  // fichiers déjà refusés (doublons) : pas retéléchargés à chaque relevé
  const vus: string[] = JSON.parse(settings.cloud_deja_vus || "[]")
  const sous = settings.cloud_entree_sous === "1"
  // le dossier Trié (et ses années) n'est jamais réimporté, même s'il est sous le dossier d'entrée
  const motif = (settings.cloud_trie || "").replace(/\/$/, "")
  const trie = motif
    ? new RegExp(
        "^" +
          motif
            .replace(/[.*+?^$()|[\]\\]/g, "\\$&")
            .replace("\\{annee\\}", "\\d{4}")
            .replace("{annee}", "\\d{4}") +
          "/"
      )
    : null
  const items = (
    JSON.parse((await rclone(["lsjson", "--files-only", ...(sous ? ["-R"] : []), entree])).toString()) as {
      Path: string
      Name: string
      MimeType: string
    }[]
  ).filter((it) => !trie?.test(joindre(entree, it.Path)))
  const nouveaux: File[] = []
  const refus: string[] = []
  let ignores = 0
  for (const it of items) {
    // nom sans extension (« Botane ») : on se fie au type annoncé par le Drive et on ajoute l'extension
    const ext = path.extname(it.Name).toLowerCase()
    const extMime = {
      "application/pdf": ".pdf",
      "image/jpeg": ".jpg",
      "image/png": ".png",
      "image/webp": ".webp",
      "image/heic": ".heic",
    }[it.MimeType]
    if (!EXTENSIONS.includes(ext) && !extMime) continue
    const nomFichier = EXTENSIONS.includes(ext) ? it.Name : it.Name + extMime
    const source = joindre(entree, it.Path)
    if (vus.includes(source)) {
      ignores++
      continue
    }
    if (await prisma.file.findFirst({ where: { userId: user.id, metadata: { path: ["source"], equals: source } } })) {
      ignores++
      continue
    }
    try {
      const buffer = await rclone(["cat", source])
      nouveaux.push(
        await ingestUnsortedFile(user, { buffer, filename: nomFichier, mimetype: it.MimeType, metadata: { source } })
      )
    } catch (e) {
      refus.push(e instanceof Error ? e.message : String(e))
      vus.push(source)
    }
  }
  if (refus.length) await updateSettings(user.id, "cloud_deja_vus", JSON.stringify(vus))
  const analyses = (async () => {
    for (const f of nouveaux) await analyserFichier(user, f).catch((e) => console.error("Analyse :", e))
  })()
  if (!analyseEnFond) await analyses
  return { importes: nouveaux.length, refus, ignores }
}

// À la validation : copie renommée dans le dossier Trié, puis retrait du dossier d'entrée.
export async function envoyerTrie(userId: string, fullPath: string, file: File, t: Transaction) {
  const settings = await getSettings(userId)
  if (!settings.cloud_trie) return
  const annee = String((t.issuedAt ?? new Date()).getFullYear())
  const [categorie, projet] = await Promise.all([
    t.categoryCode ? prisma.category.findFirst({ where: { userId, code: t.categoryCode } }) : null,
    t.projectCode ? prisma.project.findFirst({ where: { userId, code: t.projectCode } }) : null,
  ])
  const nom = nomTrie(
    { ...t, categorie: categorie?.name, projet: projet?.name },
    path.extname(file.filename || fullPath),
    settings.cloud_nom || MODELE_DEFAUT
  )
  const dest = joindre(settings.cloud_trie.replace("{annee}", annee), nom)
  await rclone(["copyto", fullPath, dest])
  const meta = (file.metadata as Record<string, unknown> | null) ?? {}
  if (typeof meta.source === "string") await rclone(["deletefile", meta.source]).catch(() => {})
  // marque la pièce comme rangée : « Trier maintenant » ne la recopie pas
  await prisma.file.update({ where: { id: file.id }, data: { metadata: { ...meta, trie: dest } } })
}

// « Trier maintenant » : range les pièces déjà validées qui ne sont pas encore dans le dossier Trié.
export async function rangerTout(user: User): Promise<{ ranges: number; erreurs: string[] }> {
  const settings = await getSettings(user.id)
  if (!settings.cloud_trie) return { ranges: 0, erreurs: ["Aucun dossier de rangement choisi"] }
  const transactions = await prisma.transaction.findMany({ where: { userId: user.id } })
  const fichiers = await prisma.file.findMany({ where: { userId: user.id, isReviewed: true } })
  const parId = new Map(fichiers.map((f) => [f.id, f]))
  let ranges = 0
  const erreurs: string[] = []
  for (const t of transactions) {
    for (const id of (t.files as string[]) ?? []) {
      const f = parId.get(id)
      if (!f || (f.metadata as Record<string, unknown> | null)?.trie) continue
      try {
        await envoyerTrie(user.id, fullPathForFile(user, f), f, t)
        ranges++
      } catch (e) {
        erreurs.push(`${f.filename} : ${e instanceof Error ? e.message.slice(0, 150) : e}`)
      }
    }
  }
  return { ranges, erreurs }
}
