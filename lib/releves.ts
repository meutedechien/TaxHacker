// Lecture des relevés bancaires : camt.053 / camt.054 (XML ISO 20022, toutes les banques suisses)
// et CSV (PostFinance, Revolut, Wise, UBS, Raiffeisen…) dont les colonnes sont reconnues par leur nom,
// parce que les banques changent leur format sans prévenir.
import { createHash } from "crypto"

export type LigneReleve = {
  date: Date
  montant: number // centimes ; négatif = argent qui sort
  devise: string
  libelle: string
  reference: string | null
}

export function lireReleve(contenu: Buffer): LigneReleve[] {
  const texte = decoder(contenu)
  return texte.trimStart().startsWith("<") ? lireCamt(texte) : lireCsv(texte)
}

// UTF-8 si possible, sinon Windows-1252 (vieux exports PostFinance)
function decoder(b: Buffer) {
  const utf8 = new TextDecoder("utf-8").decode(b)
  return (utf8.includes("�") ? new TextDecoder("windows-1252").decode(b) : utf8).replace(/^﻿/, "")
}

// ---------- camt.053 / camt.054 ----------
const balise = (xml: string, nom: string) => xml.match(new RegExp(`<(?:\\w+:)?${nom}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${nom}>`))?.[1]?.trim()
const entites = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&")

function lireCamt(xml: string): LigneReleve[] {
  const lignes: LigneReleve[] = []
  for (const [, ntry] of xml.matchAll(/<(?:\w+:)?Ntry\b[^>]*>([\s\S]*?)<\/(?:\w+:)?Ntry>/g)) {
    const amt = ntry.match(/<(?:\w+:)?Amt\b[^>]*Ccy="(\w+)"[^>]*>([\d.]+)</)
    const sens = balise(ntry, "CdtDbtInd")
    const bookg = balise(ntry, "BookgDt") ?? balise(ntry, "ValDt") ?? ""
    const jour = (balise(bookg, "Dt") ?? balise(bookg, "DtTm") ?? "").slice(0, 10)
    if (!amt || !sens || !/^\d{4}-\d{2}-\d{2}$/.test(jour)) continue
    const centimes = Math.round(parseFloat(amt[2]) * 100)
    // libellé : contrepartie + communication, sinon le texte de la banque
    const nom = balise(ntry, sens === "DBIT" ? "Cdtr" : "Dbtr")
    const textes = [nom && balise(nom, "Nm"), balise(ntry, "Ustrd"), balise(ntry, "AddtlTxInf"), balise(ntry, "AddtlNtryInf")]
    lignes.push({
      date: new Date(jour + "T00:00:00Z"),
      montant: sens === "DBIT" ? -centimes : centimes,
      devise: amt[1],
      libelle: entites([...new Set(textes.filter(Boolean))].join(" · ")) || "(sans libellé)",
      reference: balise(ntry, "AcctSvcrRef") ?? balise(ntry, "NtryRef") ?? null,
    })
  }
  return lignes
}

// ---------- CSV ----------
function decouper(ligne: string, sep: string): string[] {
  const cases: string[] = []
  let cur = "",
    guillemets = false
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i]
    if (c === '"') {
      if (guillemets && ligne[i + 1] === '"') (cur += '"'), i++
      else guillemets = !guillemets
    } else if (c === sep && !guillemets) cases.push(cur.trim()), (cur = "")
    else cur += c
  }
  cases.push(cur.trim())
  return cases
}

export function nombre(s: string | undefined): number | null {
  if (!s) return null
  let t = s.replace(/[\s'’ ]/g, "").replace(/[^\d.,+-]/g, "")
  if (!/\d/.test(t)) return null
  const virgule = t.lastIndexOf(","),
    point = t.lastIndexOf(".")
  if (virgule > point) t = t.replace(/\./g, "").replace(",", ".") // 1.234,56 ou 12,50
  else t = t.replace(/,/g, "") // 1,234.56
  const n = parseFloat(t)
  return isNaN(n) ? null : n
}

export function date(s: string | undefined): Date | null {
  if (!s) return null
  let m = s.match(/(\d{4})-(\d{2})-(\d{2})/)
  if (m) return new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`)
  m = s.match(/(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/) // 31.01.2026, 31/01/26, 31-01-2026 (Wise)
  if (m) {
    const a = m[3].length === 2 ? "20" + m[3] : m[3]
    return new Date(`${a}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}T00:00:00Z`)
  }
  return null
}

// nom de colonne → rôle (le premier motif trouvé gagne, d'où l'ordre)
const ROLES: [string, RegExp][] = [
  ["date", /^(completed date|date de comptabilisation|buchungsdatum|date comptable|booking date|date)$/i],
  ["date", /date|datum/i],
  ["credit", /cr[ée]dit|gutschrift|eingang|paid in|money in/i],
  ["debit", /d[ée]bit|lastschrift|belastung|paid out|money out/i],
  ["montant", /^(montant|amount|betrag|somme)\b/i],
  ["frais", /^(fee|frais|geb[üu]hr)/i],
  ["devise", /^(currency|devise|w[äa]hrung|monnaie)$/i],
  ["etat", /^(state|status|statut|[ée]tat)$/i],
  ["reference", /r[ée]f[ée]rence|^id$|transferwise id/i],
  ["libelle", /avis|libell|texte|description|buchungstext|details|merchant|payee|beschreibung|notification|motif|communication/i],
]

function roles(entete: string[]) {
  const r: Record<string, number> = {}
  for (const [role, motif] of ROLES)
    if (r[role] === undefined) {
      const i = entete.findIndex((h, j) => motif.test(h) && !Object.values(r).includes(j))
      if (i >= 0) r[role] = i
    }
  return r
}

function lireCsv(texte: string): LigneReleve[] {
  const lignes = texte.split(/\r?\n/).filter((l) => l.trim())
  const sep = [";", ",", "\t"].sort((a, b) => lignes.slice(0, 20).join("").split(b).length - lignes.slice(0, 20).join("").split(a).length)[0]
  // en-tête = première ligne qui a une colonne date ET une colonne montant (PostFinance met d'abord compte, période…)
  let debut = -1,
    r: Record<string, number> = {}
  for (let i = 0; i < Math.min(lignes.length, 30); i++) {
    r = roles(decouper(lignes[i], sep))
    if (r.date !== undefined && (r.montant !== undefined || r.credit !== undefined || r.debit !== undefined)) {
      debut = i
      break
    }
  }
  if (debut < 0) throw new Error("Colonnes non reconnues : il faut au moins une date et un montant (ou crédit/débit).")
  const sortie: LigneReleve[] = []
  for (const l of lignes.slice(debut + 1)) {
    const c = decouper(l, sep)
    const d = date(c[r.date])
    if (!d) continue // lignes de total, pied de page…
    if (r.etat !== undefined && c[r.etat] && !/completed|termin|effectu|abgeschlossen|booked/i.test(c[r.etat])) continue
    let m: number | null
    if (r.montant !== undefined) m = nombre(c[r.montant])
    else {
      const cr = nombre(c[r.credit]),
        db = nombre(c[r.debit])
      m = cr === null && db === null ? null : (cr ?? 0) - Math.abs(db ?? 0)
    }
    if (m === null || m === 0) continue
    m -= Math.abs(nombre(c[r.frais]) ?? 0) // Revolut : les frais à part
    sortie.push({
      date: d,
      montant: Math.round(m * 100),
      devise: (r.devise !== undefined && /^[A-Z]{3}$/.test(c[r.devise]) && c[r.devise]) || "CHF",
      libelle: (r.libelle !== undefined && c[r.libelle]) || "(sans libellé)",
      reference: (r.reference !== undefined && c[r.reference]) || null,
    })
  }
  return sortie
}

// empreinte stable : réimporter le même relevé (ou une période qui chevauche) ne crée pas de doublon ;
// deux lignes identiques le même jour restent distinctes grâce à leur rang.
export function empreintes(compte: string, lignes: LigneReleve[]): string[] {
  const vus = new Map<string, number>()
  return lignes.map((l) => {
    const cle = [compte, l.date.toISOString().slice(0, 10), l.montant, l.devise, l.reference ?? l.libelle].join("|")
    const n = (vus.get(cle) ?? 0) + 1
    vus.set(cle, n)
    return createHash("sha256").update(cle + "|" + n).digest("hex")
  })
}

// fournisseur lisible tiré du libellé de la banque : « Achat/service du 26.10.2026, Manor AG - 725 (VEVS) » → « Manor »
const ALIAS: Record<string, string> = { amzn: "Amazon", aliexpress: "AliExpress", "sp lightburn softwar": "LightBurn", "post ch": "La Poste" }
const PETITS = new Set(["de", "du", "des", "la", "le", "les", "and", "et", "von", "der"])
export function fournisseurDe(libelle: string): string | null {
  const l = libelle.trim()
  if (/^(Prix pour|Bouclement des intérêts|Crédit Postfinance Card)/i.test(l)) return "PostFinance"
  if (/^Transfert (du|sur) compte/i.test(l)) return "Transfert entre comptes"
  let s = l
    .replace(/^(Achat\/service|Achat\/shopping en ligne|Achat|Paiement) du [\d.]+,\s*/i, "")
    .replace(/^(Débit|Paiement|Virement|Ordre) (à|a|de|pour)\s+/i, "")
    .replace(/^Crédit de\s+/i, "")
    .replace(/^\d+\s*-\s*/, "") // « 5402 - www.jumbo.ch »
    .replace(/^www\./i, "")
    .split(/[*,]/)[0] // « AMZN Mktp FR*NO8… », « Post CH AG, Log.-Services »
    .replace(/\s*-\s*\d.*$|-\d{3,}.*$/, "") // « Manor AG - 725 », « Interdiscount-3075 Vevey »
    .replace(/\([^)]*\)/g, "")
    .replace(/\.(com|ch|fr|de|net|org)\b.*$/i, "")
    .replace(/\b(AG|SA|S\.A\.|Sàrl|SARL|GmbH|Ltd|Inc|Mktp FR|Mktp)(?=\s|$)\.?/gi, "")
    .replace(/\s+/g, " ")
    .trim()
  if (!s) return null
  const alias = ALIAS[s.toLowerCase()]
  if (alias) return alias
  // TOUT EN CAPITALES (sauf sigles courts comme BFH, IKEA) ou tout en minuscules → Majuscule Initiale
  if ((s === s.toUpperCase() && s.replace(/[^A-Za-zÀ-ÿ]/g, "").length > 4) || s === s.toLowerCase())
    s = s
      .toLowerCase()
      .split(" ")
      .map((m, i) => (i > 0 && PETITS.has(m) ? m : m.charAt(0).toUpperCase() + m.slice(1)))
      .join(" ")
  return s
}
