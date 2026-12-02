// Icône d'onglet : initiales de l'association ouverte, sur une couleur tirée de son nom
import { initiales, nomAsso } from "@/lib/associations"
import { getSelfHostedUser } from "@/models/users"

export async function GET() {
  const u = await getSelfHostedUser()
  const nom = u ? nomAsso(u) : "Compta"
  const ini = initiales(nom)
  let h = 0
  for (const c of nom) h = (h * 31 + c.charCodeAt(0)) % 360
  const taille = ini.length > 2 ? 15 : 20
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="hsl(${h} 55% 32%)"/>
<text x="16" y="16" dy=".35em" text-anchor="middle" font-family="system-ui,-apple-system,Helvetica,sans-serif" font-weight="800" font-size="${taille}" fill="#fff">${ini.replace(/[<&]/g, "")}</text></svg>`
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "no-store" } })
}
