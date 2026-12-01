// Dépôt depuis le téléphone : fichier(s) + description → « À trier », analyse lancée en arrière-plan.
// Ouvert aux autres instances (une par association) : CORS sur le même hôte.
import { analyserFichier } from "@/ai/analyze-file"
import { getCurrentUser } from "@/lib/auth"
import { ingestUnsortedFile } from "@/lib/uploads"
import { updateFile } from "@/models/files"
import { NextRequest, NextResponse } from "next/server"

const cors = (req: NextRequest) => ({
  "Access-Control-Allow-Origin": req.headers.get("origin") || "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
})

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, { status: 204, headers: cors(req) })
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser()
  const form = await req.formData()
  const description = String(form.get("description") || "").trim()
  const fichiers = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0)
  if (!fichiers.length) return NextResponse.json({ success: false, error: "Aucun fichier" }, { status: 400, headers: cors(req) })

  const refus: string[] = []
  for (const f of fichiers) {
    const file = await ingestUnsortedFile(user, {
      buffer: Buffer.from(await f.arrayBuffer()),
      filename: f.name,
      mimetype: f.type,
      metadata: { lastModified: f.lastModified, description },
    }).catch((e) => void refus.push(e.message))
    if (!file) continue
    // ponytail: analyse lancée sans file d'attente ; plusieurs envois d'un coup = analyses en parallèle sur Ollama
    void analyserFichier(user, file).then(async (r) => {
      if (description) {
        await updateFile(file.id, user.id, { cachedParseResult: { ...(r.data?.output ?? {}), description } })
      }
    })
  }
  const count = fichiers.length - refus.length
  if (refus.length) return NextResponse.json({ success: false, count, error: refus.join("\n") }, { headers: cors(req) })
  return NextResponse.json({ success: true, count }, { headers: cors(req) })
}
