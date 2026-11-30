import fs from "fs/promises"
import path from "path"

// Pictos Iconify gardés sur le disque du serveur : téléchargés une seule fois, puis servis localement
// (le serveur public limite le nombre de demandes).
const DIR = path.join(process.env.UPLOAD_PATH || "/tmp", ".icones")
const OK = /^[a-z0-9-]+$/
// Secours si Iconify refuse (429) : les mêmes pictos sur jsDelivr.
const SECOURS: Record<string, (n: string) => string> = {
  lucide: (n) => `https://cdn.jsdelivr.net/npm/lucide-static/icons/${n}.svg`,
  tabler: (n) => `https://cdn.jsdelivr.net/npm/@tabler/icons/icons/outline/${n}.svg`,
  mdi: (n) => `https://cdn.jsdelivr.net/npm/@mdi/svg/svg/${n}.svg`,
}

export async function GET(_req: Request, { params }: { params: Promise<{ set: string; name: string }> }) {
  const { set, name } = await params
  if (!OK.test(set) || !OK.test(name)) return new Response("nom invalide", { status: 400 })
  const file = path.join(DIR, `${set}--${name}.svg`)
  let svg = await fs.readFile(file, "utf8").catch(() => "")
  if (!svg) {
    let r = await fetch(`https://api.iconify.design/${set}/${name}.svg`)
    if (!r.ok && SECOURS[set]) r = await fetch(SECOURS[set](name))
    if (!r.ok) return new Response("picto indisponible", { status: r.status })
    svg = await r.text()
    await fs.mkdir(DIR, { recursive: true })
    await fs.writeFile(file, svg)
  }
  return new Response(svg, {
    headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=31536000, immutable" },
  })
}
