// Mots de passe et codes : hachés (scrypt), comparés en temps constant, essais limités.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto"
import { readFileSync, writeFileSync } from "fs"
import path from "path"

export function hacher(secret: string) {
  const sel = randomBytes(16).toString("hex")
  return `${sel}:${scryptSync(secret, sel, 32).toString("hex")}`
}

export function verifier(secret: string, stocke: string) {
  const [sel, h] = stocke.split(":")
  if (!sel || !h) return false
  return timingSafeEqual(scryptSync(secret, sel, 32), Buffer.from(h, "hex"))
}

// 5 erreurs → bloqué 15 min (par clé : jeton de membre, ou « admin »)
// ponytail: en mémoire, remis à zéro au redémarrage du conteneur ; suffisant pour une asso
const essais = new Map<string, { n: number; jusqua: number }>()
export function bloque(cle: string) {
  const e = essais.get(cle)
  return !!e && e.n >= 5 && Date.now() < e.jusqua
}
export function noterEssai(cle: string, reussi: boolean) {
  if (reussi) return void essais.delete(cle)
  const e = essais.get(cle) ?? { n: 0, jusqua: 0 }
  if (Date.now() > e.jusqua) e.n = 0
  e.n++
  e.jusqua = Date.now() + 15 * 60 * 1000
  essais.set(cle, e)
}

// ---------- mot de passe administrateur (fichier à côté des uploads) ----------
const FICHIER = path.join(process.env.UPLOAD_PATH || "./data/uploads", "..", "admin.json")
export const COOKIE_ADMIN = "th_admin"

export function hashAdmin(): string | null {
  try {
    return JSON.parse(readFileSync(FICHIER, "utf8")).hash || null
  } catch {
    return null
  }
}
export function definirAdmin(mdp: string) {
  writeFileSync(FICHIER, JSON.stringify({ hash: hacher(mdp) }), { mode: 0o600 })
}
// le cookie prouve qu'on connaît le mot de passe ; changer le mot de passe déconnecte tout le monde
export const jetonAdmin = (hash: string) => createHmac("sha256", process.env.BETTER_AUTH_SECRET || "taxhacker").update(hash).digest("hex")
export function estAdmin(cookie: string | undefined) {
  const h = hashAdmin()
  if (!h) return true // aucun mot de passe choisi : ouvert, comme avant
  if (!cookie) return false
  const a = Buffer.from(cookie),
    b = Buffer.from(jetonAdmin(h))
  return a.length === b.length && timingSafeEqual(a, b)
}
