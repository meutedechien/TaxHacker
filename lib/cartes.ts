// Moyens de paiement : lecture sur le ticket + carnet des cartes connues (réglage « known_cards »).
// Carnet = { "1970": { qui: "Emilien", moyen: "PostFinance Card" } } ; il s'apprend à l'enregistrement.
import { getSettings, updateSettings } from "@/models/settings"
import { prisma } from "@/lib/db"

export type Carnet = Record<string, { qui: string; moyen: string }>

export const MOYENS = ["Espèces", "PostFinance Card", "Carte bancaire", "Revolut", "Wise", "TWINT", "Virement", "Facture"]

export function lireCarnet(raw?: string): Carnet {
  try {
    return JSON.parse(raw || "{}")
  } catch {
    return {}
  }
}

// 4 derniers chiffres d'un numéro masqué : XXXXXXXXXXXX1970, **** 1970, ...1970
export function chiffresCarte(texte: string): string {
  const m = texte.match(/(?:[X*•.]{3,}[\s-]?){1,4}(\d{4})\b/i)
  return m?.[1] ?? ""
}

export function moyenDepuisTexte(texte: string): string {
  const t = texte.toLowerCase()
  if (/twint/.test(t)) return "TWINT"
  if (/revolut/.test(t)) return "Revolut"
  if (/\bwise\b/.test(t)) return "Wise"
  if (/p[oa0]st\s*-?\s*finance|post\s*card/.test(t)) return "PostFinance Card" // OCR : « PastFinance »
  if (chiffresCarte(texte) || /visa|mastercard|maestro|debit|contactless|sans contact|kartenzahlung/.test(t)) return "Carte bancaire"
  if (/esp[eè]ces|\bbar\b|bargeld|\bcash\b|comptant|rendu|r[uü]ckgeld|monnaie rendue/.test(t)) return "Espèces"
  return ""
}

const norme = (s: string) => s.normalize("NFD").replace(/[^a-z0-9]/gi, "").toLowerCase()

// Facture émise PAR l'asso (nom du profil comme fournisseur, ou juste sous « Facturé par ») = recette.
export function estRecette(nomAsso: string, out: Record<string, string>): boolean {
  const cle = norme(nomAsso).slice(0, 12) // ponytail: 12 premiers caractères, tolère « trompette(s) »
  if (cle.length < 4) return false
  if (norme(out.merchant || "").startsWith(cle)) return true
  const m = (out.text || "").match(/factur[ée]e?\s+par[^\n]*\n\s*([^\n]+)/i)
  return !!m && norme(m[1]).startsWith(cle)
}

// Après l'analyse : complète moyen, carte et payeur à partir du texte lu et du carnet.
export async function completerPaiement(userId: string, out: Record<string, string>): Promise<Record<string, string>> {
  const texte = out.text || ""
  const carte = (out.carte || "").replace(/\D/g, "").slice(-4) || chiffresCarte(texte)
  const carnet = lireCarnet((await getSettings(userId)).known_cards)
  const connu = carte ? carnet[carte] : undefined
  const moyen = connu?.moyen || moyenDepuisTexte(texte) || out.moyen_paiement || ""
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { businessName: true } })
  return {
    ...out,
    ...(estRecette(user?.businessName || "", out) ? { type: "income" } : {}),
    carte,
    moyen_paiement: moyen,
    // carte inconnue : signalée dans « Payé par », à remplacer par le nom (appris à l'enregistrement)
    paye_par: connu?.qui || (carte ? `❓ carte …${carte}` : out.paye_par || ""),
  }
}

// À l'enregistrement : carte connue → remplit « Payé par » et le moyen (même après coup) ;
// carte inconnue avec un payeur → apprise ; nouveau moyen → ajouté au menu.
export async function apprendreCarte(userId: string, extraJson: unknown) {
  const extra = (extraJson ?? {}) as Record<string, unknown> // modifié sur place : c'est ce qui est enregistré
  const texte = (k: string) => String(extra[k] ?? "").trim()
  const carte = texte("carte").replace(/\D/g, "").slice(-4)
  const carnet = lireCarnet((await getSettings(userId)).known_cards)
  const connue = carte.length === 4 ? carnet[carte] : undefined
  if (connue) {
    if (!texte("paye_par") || texte("paye_par").startsWith("❓")) extra.paye_par = connue.qui
    if (!texte("moyen_paiement")) extra.moyen_paiement = connue.moyen
  }

  const moyen = texte("moyen_paiement")
  if (moyen) {
    const f = await prisma.field.findFirst({ where: { userId, code: "moyen_paiement" } })
    const opts = Array.isArray(f?.options) ? (f.options as string[]) : null
    if (f && opts && !opts.includes(moyen)) await prisma.field.update({ where: { id: f.id }, data: { options: [...opts, moyen] } })
  }

  const qui = texte("paye_par")
  if (carte.length !== 4 || !qui || qui.startsWith("❓") || connue?.qui === qui) return
  carnet[carte] = { qui, moyen: moyen || connue?.moyen || "Carte bancaire" }
  await updateSettings(userId, "known_cards", JSON.stringify(carnet))
}
