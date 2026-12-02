// API de la page membre : chaque appel vérifie le lien + le code (en-tête X-Code).
import { analyserFichier } from "@/ai/analyze-file"
import { bloque, hacher } from "@/lib/secret"
import { membreAutorise, ticketsDuMembre } from "@/lib/membres"
import { ingestUnsortedFile } from "@/lib/uploads"
import { prisma } from "@/lib/db"
import { updateFile } from "@/models/files"
import { NextRequest, NextResponse } from "next/server"

export async function POST(req: NextRequest, { params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params
  if (bloque(jeton)) return NextResponse.json({ erreur: "Trop d'essais" }, { status: 429 })
  const m = await membreAutorise(jeton, req.headers.get("x-code") || "")
  if (!m) return NextResponse.json({ erreur: "Code incorrect" }, { status: 401 })
  const user = await prisma.user.findUnique({ where: { id: m.userId } })
  if (!user) return NextResponse.json({ erreur: "Association introuvable" }, { status: 404 })
  const form = await req.formData()

  if (form.get("action") === "liste") return NextResponse.json({ tickets: await ticketsDuMembre(m.id, user.id), provisoire: m.codeProvisoire })

  if (form.get("action") === "code") {
    const nouveau = String(form.get("nouveau") || "").trim()
    if (!/^\d{4,8}$/.test(nouveau)) return NextResponse.json({ erreur: "Le code : 4 à 8 chiffres." }, { status: 400 })
    await prisma.membre.update({ where: { id: m.id }, data: { code: hacher(nouveau), codeProvisoire: false } })
    return NextResponse.json({ ok: true })
  }

  if (form.get("action") === "envoyer") {
    const description = String(form.get("description") || "").trim().slice(0, 300)
    const aRembourser = form.get("aRembourser") === "1"
    const fichiers = form.getAll("fichiers").filter((f): f is File => f instanceof File && f.size > 0)
    if (!fichiers.length) return NextResponse.json({ erreur: "Aucun fichier" }, { status: 400 })
    const refus: string[] = []
    for (const f of fichiers.slice(0, 10)) {
      if (f.size > 20 * 1024 * 1024) { refus.push(`${f.name} : trop lourd (20 Mo au plus)`); continue }
      if (!/^(image\/|application\/pdf)/.test(f.type)) { refus.push(`${f.name} : seulement des photos ou des PDF`); continue }
      const file = await ingestUnsortedFile(user, {
        buffer: Buffer.from(await f.arrayBuffer()),
        filename: f.name,
        mimetype: f.type,
        metadata: { lastModified: f.lastModified, description, membreId: m.id, membreNom: m.nom, aRembourser },
      }).catch((e) => void refus.push(String(e.message).split(" (")[0])) // sans le nom des transactions de l'asso
      if (!file) continue
      // analyse en fond ; « payé par » et la description du membre priment sur l'IA
      void analyserFichier(user, file).then((r) =>
        updateFile(file.id, user.id, { cachedParseResult: { ...(r.data?.output ?? {}), paye_par: m.nom, ...(description ? { description } : {}) } })
      )
    }
    const count = fichiers.length - refus.length
    if (refus.length) return NextResponse.json({ erreur: refus.join("\n"), count }, { status: count ? 200 : 400 })
    return NextResponse.json({ count })
  }
  return NextResponse.json({ erreur: "Action inconnue" }, { status: 400 })
}
